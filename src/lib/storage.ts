import fs from 'node:fs/promises';
import path from 'node:path';

/**
 * Private file storage outside /public (PRD §37 & §49).
 * Structure: data/uploads/exams/{examId}/{studentId}/{original|enhanced}/{filename}
 * Served only via authenticated /api/files/[...path]
 */
const UPLOAD_ROOT = path.join(process.cwd(), 'data', 'uploads');

function sanitizeSegment(seg: string): string {
  return seg.replace(/[^a-zA-Z0-9._-]/g, '_');
}

export function getMimeFromExt(filename: string): string {
  const ext = path.extname(filename).toLowerCase();
  switch (ext) {
    case '.jpg':
    case '.jpeg':
      return 'image/jpeg';
    case '.png':
      return 'image/png';
    case '.webp':
      return 'image/webp';
    case '.heic':
      return 'image/heic';
    case '.pdf':
      return 'application/pdf';
    case '.svg':
      return 'image/svg+xml';
    default:
      return 'application/octet-stream';
  }
}

export function getExtFromMime(mimeType: string): string {
  switch (mimeType) {
    case 'image/jpeg':
      return '.jpg';
    case 'image/png':
      return '.png';
    case 'image/webp':
      return '.webp';
    case 'image/heic':
      return '.heic';
    case 'application/pdf':
      return '.pdf';
    case 'image/svg+xml':
      return '.svg';
    default:
      return '.jpg';
  }
}

export async function savePrivateFile(params: {
  examId: string;
  studentId: string;
  variant: 'original' | 'enhanced';
  filename: string;
  buffer: Buffer;
}): Promise<{ relativePath: string; apiUrl: string }> {
  const safeExam = sanitizeSegment(params.examId);
  const safeStudent = sanitizeSegment(params.studentId);
  const safeFile = sanitizeSegment(params.filename);

  const dir = path.join(UPLOAD_ROOT, 'exams', safeExam, safeStudent, params.variant);
  await fs.mkdir(dir, { recursive: true });

  const fullPath = path.join(dir, safeFile);
  await fs.writeFile(fullPath, params.buffer);

  const relativePath = ['exams', safeExam, safeStudent, params.variant, safeFile].join('/');
  return {
    relativePath,
    apiUrl: `/api/files/${relativePath}`,
  };
}

export async function readPrivateFile(segments: string[]): Promise<{
  buffer: Buffer;
  mimeType: string;
} | null> {
  if (segments.some((s) => s.includes('..') || s.includes('/') || s.includes('\\'))) {
    return null;
  }
  const fullPath = path.join(UPLOAD_ROOT, ...segments);
  const resolved = path.resolve(fullPath);
  const resolvedRoot = path.resolve(UPLOAD_ROOT);
  if (!resolved.startsWith(resolvedRoot)) {
    return null;
  }

  try {
    const buffer = await fs.readFile(resolved);
    return {
      buffer,
      mimeType: getMimeFromExt(resolved),
    };
  } catch {
    return null;
  }
}

export async function readPrivateFileByApiUrl(apiUrl: string): Promise<{
  buffer: Buffer;
  mimeType: string;
} | null> {
  const prefix = '/api/files/';
  if (!apiUrl.startsWith(prefix)) return null;
  const rel = apiUrl.slice(prefix.length);
  const segments = rel.split('/').filter(Boolean);
  return readPrivateFile(segments);
}

export async function deleteExamFiles(examId: string): Promise<void> {
  const safeExam = sanitizeSegment(examId);
  const examDir = path.join(UPLOAD_ROOT, 'exams', safeExam);
  try {
    await fs.rm(examDir, { recursive: true, force: true });
  } catch {
    // ignore if directory does not exist
  }
}

export async function deleteStudentFiles(
  examId: string,
  studentId: string
): Promise<void> {
  const safeExam = sanitizeSegment(examId);
  const safeStudent = sanitizeSegment(studentId);
  const studentDir = path.join(UPLOAD_ROOT, 'exams', safeExam, safeStudent);
  try {
    await fs.rm(studentDir, { recursive: true, force: true });
  } catch {
    // ignore if directory does not exist
  }
}

/**
 * Generate a clean, realistic handwritten-style SVG exam sheet for demo seed data
 * so the split-screen viewer & evidence highlighting work out of the box.
 */
export function buildDemoSheetSvg(params: {
  studentName: string;
  nim: string;
  className: string;
  haccpLines: string[];
  hygieneLines: string[];
  enhanced?: boolean;
}): Buffer {
  const bg = params.enhanced ? '#FFFFFF' : '#F4F1EA';
  const ink = params.enhanced ? '#0F172A' : '#334155';
  const lineCol = params.enhanced ? '#E2E8F0' : '#D6D3CD';
  const esc = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  const lines: string[] = [];
  for (let y = 130; y < 1060; y += 34) {
    lines.push(`<line x1="48" y1="${y}" x2="752" y2="${y}" stroke="${lineCol}" stroke-width="1"/>`);
  }

  const haccpText = params.haccpLines
    .map(
      (line, idx) =>
        `<text x="64" y="${214 + idx * 34}" font-family="'Segoe Print', 'Comic Sans MS', cursive" font-size="17" fill="${ink}">${esc(line)}</text>`
    )
    .join('\n');

  const hygieneStartY = 214 + (params.haccpLines.length + 2) * 34;
  const hygieneText = params.hygieneLines
    .map(
      (line, idx) =>
        `<text x="64" y="${hygieneStartY + 34 + idx * 34}" font-family="'Segoe Print', 'Comic Sans MS', cursive" font-size="17" fill="${ink}">${esc(line)}</text>`
    )
    .join('\n');

  const shadowOverlay = params.enhanced
    ? ''
    : `<rect x="0" y="0" width="800" height="1120" fill="url(#shadow)" opacity="0.22"/>`;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="1120" viewBox="0 0 800 1120">
  <defs>
    <linearGradient id="shadow" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#000000" stop-opacity="0.25"/>
      <stop offset="50%" stop-color="#000000" stop-opacity="0"/>
      <stop offset="100%" stop-color="#000000" stop-opacity="0.35"/>
    </linearGradient>
  </defs>
  <rect width="800" height="1120" fill="${bg}"/>
  <line x1="56" y1="0" x2="56" y2="1120" stroke="#FDA4AF" stroke-width="1.5" opacity="0.6"/>
  ${lines.join('\n')}
  <text x="64" y="54" font-family="system-ui, sans-serif" font-size="14" font-weight="700" fill="#475569">LEMBAR JAWABAN UJIAN AKHIR SEMESTER — KEAMANAN PANGAN</text>
  <text x="64" y="88" font-family="'Segoe Print', 'Comic Sans MS', cursive" font-size="18" fill="${ink}">Nama : ${esc(params.studentName)}</text>
  <text x="470" y="88" font-family="'Segoe Print', 'Comic Sans MS', cursive" font-size="18" fill="${ink}">NIM : ${esc(params.nim)}</text>
  <text x="64" y="120" font-family="'Segoe Print', 'Comic Sans MS', cursive" font-size="17" fill="${ink}">Kelas : ${esc(params.className)}</text>

  <text x="64" y="180" font-family="'Segoe Print', 'Comic Sans MS', cursive" font-size="18" font-weight="700" fill="${ink}" text-decoration="underline">Bagian A — HACCP (Catatan Tambahan)</text>
  ${haccpText}

  <text x="64" y="${hygieneStartY}" font-family="'Segoe Print', 'Comic Sans MS', cursive" font-size="18" font-weight="700" fill="${ink}" text-decoration="underline">Bagian B — Higiene dan Sanitasi Makanan</text>
  ${hygieneText}
  ${shadowOverlay}
</svg>`;

  return Buffer.from(svg, 'utf8');
}
