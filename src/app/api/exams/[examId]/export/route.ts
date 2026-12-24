import ExcelJS from 'exceljs';
import { NextResponse } from 'next/server';
import { getSessionUserId } from '@/lib/auth';
import { readDb } from '@/lib/db';

/**
 * PRD §24 — One-Click Excel Export:
 * - Format: No. | Nama | Nilai | Alasan obyektifitas penilaian
 * - Background putih, font hitam, tanpa warna-warni, header bold, 1 sheet,
 *   wrap text pada kolom alasan, sortable (autoFilter), format .xlsx.
 * Also supports ?format=csv and ?format=json (PRD §25).
 */
export async function GET(
  req: Request,
  context: { params: Promise<{ examId: string }> }
) {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { examId } = await context.params;
  const { searchParams } = new URL(req.url);
  const sort = searchParams.get('sort') || 'score_asc';
  const format = searchParams.get('format') || 'xlsx';
  const group = searchParams.get('group') || 'all';

  const db = await readDb();
  const exam = db.exams.find((e) => e.id === examId && e.userId === userId);
  if (!exam) {
    return NextResponse.json({ error: 'Ujian tidak ditemukan.' }, { status: 404 });
  }

  const submissions = db.submissions
    .filter((s) => s.examId === exam.id)
    .sort((a, b) => {
      const scoreA = a.gradingResult?.finalScore ?? 0;
      const scoreB = b.gradingResult?.finalScore ?? 0;
      if (sort === 'score_desc') return scoreB - scoreA;
      if (sort === 'name_asc') return a.student.name.localeCompare(b.student.name);
      if (sort === 'nim_asc') {
        return (a.student.studentId || '').localeCompare(b.student.studentId || '');
      }
      return scoreA - scoreB;
    });

  const safeFileSlug = `${exam.examName}-${exam.className}`
    .replace(/[^a-zA-Z0-9-_]+/g, '_')
    .slice(0, 60);

  if (format === 'siakad') {
    const roster = exam.roster || [];
    const filteredRoster =
      group === 'all' ? roster : roster.filter((r) => (r.group || '') === group);

    const normalizeNim = (v?: string | null) =>
      (v || '').replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
    const normalizeName = (v?: string | null) =>
      (v || '')
        .replace(/\(\?\)/g, '')
        .replace(/[^a-zA-Z0-9\s]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .toLowerCase();

    const byNim = new Map<string, (typeof submissions)[number]>();
    const byName = new Map<string, (typeof submissions)[number]>();
    for (const s of submissions) {
      const nk = normalizeNim(s.student.studentId);
      if (nk && !byNim.has(nk)) byNim.set(nk, s);
      const mk = normalizeName(s.student.name);
      if (mk && !byName.has(mk)) byName.set(mk, s);
    }

    const siakadWb = new ExcelJS.Workbook();
    siakadWb.creator = 'ZanGrade';
    siakadWb.created = new Date();
    const siakadSheet = siakadWb.addWorksheet('Nilai');

    const headers = [
      'NIM',
      'NAMA',
      'Periode 1 # Kognitif # UTS Ujian Tulis(20 %)',
      'Periode 2 # Kognitif # UAS Ujian Tulis(25 %)',
      'Periode 2 # Kegiatan Partisipatif # Tugas Berbasis Kasus(55 %)',
    ];
    siakadSheet.addRow(headers);

    const rowsToWrite =
      filteredRoster.length > 0
        ? filteredRoster.map((r) => {
            const matched =
              byNim.get(normalizeNim(r.nim)) || byName.get(normalizeName(r.name));
            const uasScore =
              typeof matched?.gradingResult?.finalScore === 'number'
                ? matched.gradingResult.finalScore
                : 0;
            return [r.nim, r.name, 0, uasScore, 0];
          })
        : submissions.map((s) => [
            s.student.studentId || '',
            s.student.name,
            0,
            typeof s.gradingResult?.finalScore === 'number'
              ? s.gradingResult.finalScore
              : 0,
            0,
          ]);

    for (const rowVals of rowsToWrite) {
      siakadSheet.addRow(rowVals);
    }

    siakadSheet.columns = [
      { width: 15 },
      { width: 42 },
      { width: 44 },
      { width: 44 },
      { width: 58 },
    ];

    const headerRow = siakadSheet.getRow(1);
    headerRow.font = { name: 'Calibri', size: 11, bold: true };

    const groupSlug =
      group === 'all' ? 'SEMUA' : group.replace(/[^a-zA-Z0-9]+/g, '_');
    const siakadBuf = await siakadWb.xlsx.writeBuffer();

    return new NextResponse(new Uint8Array(siakadBuf), {
      status: 200,
      headers: {
        'Content-Type':
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="Nilai_${safeFileSlug}_${groupSlug}.xlsx"`,
      },
    });
  }

  if (format === 'json') {
    const payload = {
      exam: {
        courseName: exam.courseName,
        examName: exam.examName,
        className: exam.className,
        semester: exam.semester,
        lecturer: exam.lecturer,
        gradingPolicyVersion: exam.gradingPolicyVersion,
      },
      results: submissions.map((s, idx) => ({
        no: idx + 1,
        name: s.student.name,
        nim: s.student.studentId,
        finalScore: s.gradingResult?.finalScore ?? null,
        aiScore: s.gradingResult?.aiScore ?? null,
        confidence: s.aiConfidence,
        reason: s.gradingResult?.reason || '',
      })),
    };
    return new NextResponse(JSON.stringify(payload, null, 2), {
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': `attachment; filename="ZanGrade_${safeFileSlug}.json"`,
      },
    });
  }

  if (format === 'csv') {
    const escCsv = (val: string | number) => `"${String(val).replace(/"/g, '""')}"`;
    const lines = [
      ['No.', 'Nama', 'NIM', 'Nilai', 'Alasan obyektifitas penilaian'].map(escCsv).join(','),
      ...submissions.map((s, idx) =>
        [
          idx + 1,
          s.student.name,
          s.student.studentId || '',
          s.gradingResult?.finalScore ?? '',
          s.gradingResult?.reason || '',
        ]
          .map(escCsv)
          .join(',')
      ),
    ];
    return new NextResponse('\uFEFF' + lines.join('\r\n'), {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="ZanGrade_${safeFileSlug}.csv"`,
      },
    });
  }

  // Default: PRD §24 strict clean white/black Excel (.xlsx)
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'ZanGrade';
  workbook.created = new Date();

  const sheet = workbook.addWorksheet('Rekap Nilai', {
    views: [{ state: 'frozen', ySplit: 1 }],
  });

  sheet.columns = [
    { header: 'No.', key: 'no', width: 7 },
    { header: 'Nama', key: 'nama', width: 30 },
    { header: 'Nilai', key: 'nilai', width: 12 },
    { header: 'Alasan obyektifitas penilaian', key: 'alasan', width: 68 },
  ];

  // Style header row: white background, black bold font, clean thin border
  const headerRow = sheet.getRow(1);
  headerRow.height = 24;
  headerRow.eachCell((cell) => {
    cell.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FF000000' } };
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FFFFFFFF' },
    };
    cell.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FF000000' } },
      bottom: { style: 'medium', color: { argb: 'FF000000' } },
      left: { style: 'thin', color: { argb: 'FFD1D5DB' } },
      right: { style: 'thin', color: { argb: 'FFD1D5DB' } },
    };
  });
  headerRow.getCell(1).alignment = { vertical: 'middle', horizontal: 'center' };
  headerRow.getCell(3).alignment = { vertical: 'middle', horizontal: 'right' };

  submissions.forEach((s, idx) => {
    const row = sheet.addRow({
      no: idx + 1,
      nama: s.student.name,
      nilai: s.gradingResult?.finalScore ?? '',
      alasan: s.gradingResult?.reason || '',
    });

    row.eachCell((cell, colNumber) => {
      cell.font = { name: 'Calibri', size: 11, bold: false, color: { argb: 'FF000000' } };
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FFFFFFFF' },
      };
      cell.alignment = {
        vertical: 'top',
        horizontal: colNumber === 1 ? 'center' : colNumber === 3 ? 'right' : 'left',
        wrapText: true,
      };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFE5E7EB' } },
        bottom: { style: 'thin', color: { argb: 'FFE5E7EB' } },
        left: { style: 'thin', color: { argb: 'FFE5E7EB' } },
        right: { style: 'thin', color: { argb: 'FFE5E7EB' } },
      };
    });
  });

  // Enable Excel AutoFilter (sortable)
  sheet.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: Math.max(1, submissions.length + 1), column: 4 },
  };

  const buffer = await workbook.xlsx.writeBuffer();

  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      'Content-Type':
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="ZanGrade_${safeFileSlug}.xlsx"`,
    },
  });
}
