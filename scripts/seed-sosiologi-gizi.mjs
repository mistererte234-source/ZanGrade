import fs from 'node:fs/promises';
import path from 'node:path';

const DB_PATH = path.join(process.cwd(), 'data', 'zangrade-db.json');

const KELAS_1 = [
  ['192251002', 'AULIA RAHMA ARROFIQI'],
  ['192251003', 'ALFINA FAZA AULIYA'],
  ['192251004', 'NAYLAH AN NAJWA'],
  ['192251008', 'PRINCESSA AGHNIA AULIA'],
  ['192251011', 'KAYLA SYAHIRA'],
  ['192251012', 'KAYSAN NAJIB MURTAZA'],
  ['192251013', 'KEYSHA EKA NALIKA FIBRIANTI'],
  ['192251014', 'SHAFINA ZHAMETA HANA RAMADHANI'],
  ['192251016', 'FITRIA AMALIA'],
  ['192251018', 'VALLERY KIRANA PUTRI ISLAMY'],
  ['192251023', 'LAILATUN NIKMATUL AZIZAH'],
  ['192251024', 'EVELYN HUDOYO'],
  ['192251025', 'NUFAISAH KIRANA PUSPA'],
  ['192251026', 'ATHAYA KHANSA ALKALIFI PASARIBU'],
  ['192251027', 'AZKIYA MAGHFIRO RAMADHANTY'],
  ['192251031', 'MATHILDA AZARYA QIEZZA PUTRI HARVIN'],
  ['192251032', 'TASYA ZHAHIRAH PUTRI'],
  ['192251034', 'ERIN AZZURIDA ANWAR'],
  ['192251041', 'DAVINA AZZAHRA PUTRI FADJAR'],
  ['192251049', 'ALIKA YUDARMA'],
  ['192251050', 'Alya Nadhiifah Maarif'],
  ['192251051', 'Alya Nur Rosyidah'],
  ['192251052', 'Alya Shifya Adimawan'],
  ['192251053', 'Ananda Nuril Aulya'],
  ['192251054', 'Andrea Amabel Irwina Permono'],
  ['192251055', 'Angelina Nikita Ayu Anandry'],
  ['192251056', 'Araya Visesa Goenawan'],
  ['192251060', 'Davina Najmah Mumtaz'],
  ['192251068', 'KAYLA DEWI LAYSIAH'],
  ['192251069', "Khairunnisa' Ahna Khayyiroh"],
  ['192251071', 'Yasminnisa Aulia Latifah'],
  ['192251072', 'Seloh Situmorang'],
  ['192251075', 'Mochammad Firdaus Syarafy'],
  ['192251076', 'Laluna Sabilillah'],
  ['192251077', 'Zharra Kumala Putri Aryvani'],
  ['192251078', 'Maisaroh Salma Sabillah'],
  ['192251079', 'Vera Fachriza'],
  ['192251080', 'Nayfa Hasna Chusaini'],
  ['192251082', 'Rafa Mayda Alifa'],
  ['192251083', 'Nadiva Naura Putri'],
  ['192251084', 'Neyna Hafiya Zahra'],
  ['192251090', 'Anindya Az Zahra Puspita Hayyun'],
  ['192251092', 'Hadziqa Raisa Medina'],
  ['192251093', 'Putri Kaila Adena Arinta'],
  ['192251095', 'Syadsya Reza Cahaya'],
  ['192251096', 'Faragisca Dinastya Agusta'],
  ['192251097', 'Noor Kholisah Fitriyah Zahira'],
  ['192251100', 'Tasya Nur Amalia'],
  ['192251101', 'Charlenne Blessia Annabelle Santosa'],
  ['192251102', 'CHOZAINURIZKA HANNISA DWIRAMADHANI'],
  ['192251103', 'SAFIRA MERRYANA MONIQUEM'],
  ['192251105', 'DYAN AZMI RAISYA'],
  ['192251110', 'AILEEN FELICIA SIRENDEN'],
  ['192251113', 'ANINDYA LINTANG AULIA'],
  ['192251114', 'AREN BINTANG GANESHA'],
  ['192251115', 'AWAYNA ANGELITA PUTRI'],
  ['192251116', 'AZALIA FARANIS RAFAEYFA'],
  ['192251117', 'CASSANDRA PUTRI PRAMESTHI WALLA'],
  ['192251120', 'DAVITA LAILATUZ ZAKIYAH'],
  ['192251123', 'FEYLA BETARIZKI PRIYAMBODO'],
  ['192251125', 'HENRY FARHAT ISNARGONO'],
  ['192251128', 'KHALID WICAKSANA PRASAJA'],
  ['192251131', 'MARSHYA ANGELINE CHRISDIYANTO'],
  ['192251132', 'NAYLA MAZIDA RAHMAN'],
  ['192251137', 'NUR AZIZAH SYAWALIA'],
  ['192251138', 'PRISCILA KARIN APRISA JOHAR'],
  ['192251140', 'SHAFIRA MAHARNI JANNATI'],
  ['192251141', 'TARIFA HAFIZA'],
  ['192251142', 'ULIL AFWA WAL AFIYAH'],
  ['192251143', 'AMANDA SHINTA RAHMADIA'],
  ['192251154', 'NABILA RISKA AZIZAH'],
  ['192251156', 'TANIA BUNGA TRISTANTY'],
  ['192251157', 'TAZKIA ZAHIRA MAULIDA'],
];

const KELAS_2 = [
  ['192221121', 'ANDIN RIVAL HARNANDI'],
  ['192251001', 'CICIK NUR ANGGRAINI'],
  ['192251005', 'LAKEIZHA KAYLA RACHMAN'],
  ['192251006', 'CELINE JESSYCA KRISTIANTO'],
  ['192251007', 'AZKIYATUL MAFAZA'],
  ['192251009', 'AFRIZAL EKO PRASETYO'],
  ['192251010', 'SAFINATUR ROHMAH'],
  ['192251015', 'GARNETA AIRA BELVANA DEVI'],
  ['192251017', 'TALENTA ENZELYNE'],
  ['192251019', 'NEISSA AZZAHRA AINURRAHMA'],
  ['192251020', 'CALLOSA ARDEN RYAN OZORA'],
  ['192251022', 'M. IKMAL MAULIDAN RAHMATULLAH'],
  ['192251028', 'NADHIFAH DIKAPUTRI PRASETIAWAN'],
  ['192251029', 'ARIMBI KHANSA WIBOWO'],
  ['192251030', 'FADILAH RIZQI RAMADHANIA'],
  ['192251033', 'AYUNDA INAYAH LABIBAH RAHMANIA'],
  ['192251035', "NASWA NISA'UZ DZAKIYAH SHAFA"],
  ['192251036', 'FETRYANISA BINTANG KUKU'],
  ['192251037', 'ROHAIDIA'],
  ['192251038', 'AMANDA AULIA FITRIANI HARIS'],
  ['192251039', 'NUR LAILA LAMKHAH'],
  ['192251040', 'FARAH AULIA'],
  ['192251042', 'ULFA SUCI AYUWIJAYA'],
  ['192251043', 'AZZAHRA APRILIA'],
  ['192251044', 'SHINTA PUTRI MAHARANI'],
  ['192251045', 'HAWA SYAHIRAH THIFAL'],
  ['192251046', 'ALIFIA ZHAFIRAH'],
  ['192251047', 'ANISA ZULAICHA'],
  ['192251048', 'NAYLA DWI APRILIA'],
  ['192251057', 'Ardani Rahmanisa Putri'],
  ['192251058', 'Athaya Ramadhani Alifianto Putri'],
  ['192251059', 'Avatara Dara Eliska'],
  ['192251062', 'HAMIDATUL FITHRIYAH'],
  ['192251063', 'IMMAKULADA FAADHILAH RAHMADANI'],
  ['192251064', 'Inas Rafa Maritza'],
  ['192251065', 'ISTIGHFARIN JAZILAH RAIHANAH'],
  ['192251066', 'Jihan Rayhana Inara Putri R'],
  ['192251067', 'JUNGE ALTIUS ASA RABBANI'],
  ['192251073', 'Muhammad Arizza Farrel Ardani'],
  ['192251074', 'Sekar Ayu Tirta Safa'],
  ['192251081', 'Nadya Rehana Putri Arin'],
  ['192251085', 'NATALIE KYESHA HAMI'],
  ['192251086', 'Listiya Nihayah'],
  ['192251087', 'Marianne Aluri Galveston'],
  ['192251088', 'Kya San - Jaya'],
  ['192251089', "NADA HARLINA QURROTAA'YUN"],
  ['192251094', 'Arju Sulthonan Nashiro'],
  ['192251098', 'Benita Alexandra Menajang'],
  ['192251099', 'Fiona Gadis Ramadhani'],
  ['192251104', 'DHEA AYU MARTHASYA'],
  ['192251106', 'QONITA FATIMATUZZAHRO SEKARBELE'],
  ['192251107', 'STELLA DIAH PURMANTARA'],
  ['192251108', 'ADIENDA JASMINE BASSAMAH NUR AMIRAH'],
  ['192251109', 'AGISNA SYIFA FACHIRA'],
  ['192251111', 'ALIFAH NAILATUL IZZAH'],
  ['192251112', 'ALYNE PERMATA CINTA'],
  ['192251118', 'DAISY ARSYLLA PUTRI'],
  ['192251121', 'DHESTA YURI PERMATASARI'],
  ['192251122', 'DINAR ALIF RIFKA'],
  ['192251124', 'GERALDINE VALERIE ELECTRA'],
  ['192251127', 'KEISHA ALIKA FIRHANI'],
  ['192251129', 'KHALITA FERGIENIA ALIKA SYAFNI'],
  ['192251130', 'MAHESWARI CITA MULYADIJA'],
  ['192251133', 'NAYLA ZALFA KHALISA'],
  ['192251134', 'NIHAYAH MUMTAZAH'],
  ['192251139', 'RAIHANA AULIA SYIFA'],
  ['192251145', 'KEYNE AZIZAH SUSILO'],
  ['192251146', 'LUTHFIYYAH ZAHRA'],
  ['192251147', 'MICHELLE EVANGELINA'],
  ['192251148', 'NAILA INAYAH'],
  ['192251149', 'NALINA MAYLA RAHMA AMALIA'],
  ['192251151', 'ADINDA AROFATUN HANIFAH'],
  ['192251153', 'KIRANA DEWI NUGROHO'],
  ['192251158', 'ADINDA VIRYAL FARAH'],
];

async function main() {
  const raw = await fs.readFile(DB_PATH, 'utf8');
  const db = JSON.parse(raw);

  const targetEmail = (process.argv[2] || '').trim().toLowerCase();
  if (!targetEmail) {
    console.error('Pakai: node scripts/seed-sosiologi-gizi.mjs <email-akun-dosen>');
    console.error('Akun yang tersedia:');
    for (const u of db.users) console.error(`  - ${u.email} (${u.name})`);
    process.exit(1);
  }

  const user = db.users.find((u) => (u.email || '').toLowerCase() === targetEmail);
  if (!user) {
    console.error(`Akun "${targetEmail}" tidak ditemukan. Akun yang tersedia:`);
    for (const u of db.users) console.error(`  - ${u.email} (${u.name})`);
    process.exit(1);
  }

  const now = new Date().toISOString();
  const examId = 'exam_sosiologi_gizi_uas';

  const rubrics = [
    // Soal 1 — Kabupaten Kayangan (Total = 100)
    // A. Analisis (35)
    { id: 'sg_r1_a1', examId, questionId: 'sg_q1', questionLabel: 'Soal 1A', criterion: 'Analisis — Ketimpangan', weight: 8, expectedAnswer: 'Akses pangan bergizi, air bersih, sanitasi dan layanan kesehatan tidak merata; pengetahuan tidak otomatis dapat diterapkan.' },
    { id: 'sg_r1_a2', examId, questionId: 'sg_q1', questionLabel: 'Soal 1A', criterion: 'Analisis — Lintas sektor', weight: 8, expectedAnswer: 'Determinan berada di berbagai sektor; koordinasi lemah menghambat konvergensi intervensi spesifik dan sensitif.' },
    { id: 'sg_r1_a3', examId, questionId: 'sg_q1', questionLabel: 'Soal 1A', criterion: 'Analisis — Jangka panjang', weight: 8, expectedAnswer: 'Perbaikan gizi membutuhkan kesinambungan; orientasi hasil cepat tidak sesuai dengan kebutuhan tersebut.' },
    { id: 'sg_r1_a4', examId, questionId: 'sg_q1', questionLabel: 'Soal 1A', criterion: 'Analisis — Pertentangan kepentingan', weight: 6, expectedAnswer: 'Prioritas politik dan alokasi anggaran dapat tidak sesuai kebutuhan masyarakat.' },
    { id: 'sg_r1_a5', examId, questionId: 'sg_q1', questionLabel: 'Soal 1A', criterion: 'Analisis — Sintesis', weight: 5, expectedAnswer: 'Menghubungkan hambatan struktural dengan keterbatasan intervensi individu (PMT & edukasi tidak cukup sendiri).' },
    // B. Peran negara dan institusi politik (30)
    { id: 'sg_r1_b1', examId, questionId: 'sg_q1', questionLabel: 'Soal 1B', criterion: 'Peran Negara — Regulator', weight: 5, expectedAnswer: 'Kebijakan dan jaminan akses pangan bergizi, kesehatan, air bersih dan sanitasi.' },
    { id: 'sg_r1_b2', examId, questionId: 'sg_q1', questionLabel: 'Soal 1B', criterion: 'Peran Negara — Pelayanan publik', weight: 5, expectedAnswer: 'Penyediaan fasilitas, tenaga dan layanan yang dapat diakses.' },
    { id: 'sg_r1_b3', examId, questionId: 'sg_q1', questionLabel: 'Soal 1B', criterion: 'Peran Negara — Redistribusi', weight: 5, expectedAnswer: 'Alokasi sumber daya berdasarkan kebutuhan dan kerentanan.' },
    { id: 'sg_r1_b4', examId, questionId: 'sg_q1', questionLabel: 'Soal 1B', criterion: 'Peran Negara — Koordinasi', weight: 5, expectedAnswer: 'Integrasi program lintas sektor dan pembagian tanggung jawab.' },
    { id: 'sg_r1_b5', examId, questionId: 'sg_q1', questionLabel: 'Soal 1B', criterion: 'Peran Negara — Komitmen politik', weight: 5, expectedAnswer: 'Prioritas pembangunan gizi jangka panjang dan kesinambungan program.' },
    { id: 'sg_r1_b6', examId, questionId: 'sg_q1', questionLabel: 'Soal 1B', criterion: 'Peran Negara — Akuntabilitas', weight: 5, expectedAnswer: 'Pengawasan anggaran, pelaksanaan, indikator dan evaluasi.' },
    // C. Tiga rekomendasi kebijakan (30)
    { id: 'sg_r1_c1', examId, questionId: 'sg_q1', questionLabel: 'Soal 1C', criterion: 'Rekomendasi 1 — Konvergensi (5 relevansi + 5 kekonkretan)', weight: 10, expectedAnswer: 'Integrasi intervensi spesifik dan sensitif; sasaran bersama, koordinasi dan pembagian peran. Argumentasi panjang tidak wajib.' },
    { id: 'sg_r1_c2', examId, questionId: 'sg_q1', questionLabel: 'Soal 1C', criterion: 'Rekomendasi 2 — Anggaran berkeadilan (5 relevansi + 5 kekonkretan)', weight: 10, expectedAnswer: 'Prioritaskan wilayah/kelompok rentan berdasarkan kebutuhan dan hasil program. Alternatif setara diterima.' },
    { id: 'sg_r1_c3', examId, questionId: 'sg_q1', questionLabel: 'Soal 1C', criterion: 'Rekomendasi 3 — Komitmen berkelanjutan (5 relevansi + 5 kekonkretan)', weight: 10, expectedAnswer: 'Target jangka panjang, kesinambungan pendanaan, monitoring dan evaluasi. Nilai tiga rekomendasi terbaik yang berbeda secara substantif.' },
    // D. Sistematika (5)
    { id: 'sg_r1_d1', examId, questionId: 'sg_q1', questionLabel: 'Soal 1D', criterion: 'Sistematika dan relevansi kasus Kayangan', weight: 5, expectedAnswer: '5 = runtut & relevan; 3 = cukup runtut; 1 = sulit diikuti; 0 = tidak ada jawaban.' },

    // Soal 2 — Kecamatan Widodari (Total = 100)
    // A. Alasan pelibatan institusi agama (35)
    { id: 'sg_r2_a1', examId, questionId: 'sg_q2', questionLabel: 'Soal 2A', criterion: 'Alasan — Nilai dan norma', weight: 8, expectedAnswer: 'Agama dapat membentuk kebiasaan makan, pilihan pangan dan perilaku kesehatan.' },
    { id: 'sg_r2_a2', examId, questionId: 'sg_q2', questionLabel: 'Soal 2A', criterion: 'Alasan — Otoritas dan kepercayaan', weight: 8, expectedAnswer: 'Legitimasi tokoh agama meningkatkan potensi penerimaan pesan gizi.' },
    { id: 'sg_r2_a3', examId, questionId: 'sg_q2', questionLabel: 'Soal 2A', criterion: 'Alasan — Identitas dan keselarasan nilai', weight: 7, expectedAnswer: 'Pesan yang selaras dengan keyakinan dan identitas komunitas lebih mudah diterima.' },
    { id: 'sg_r2_a4', examId, questionId: 'sg_q2', questionLabel: 'Soal 2A', criterion: 'Alasan — Modal sosial', weight: 7, expectedAnswer: 'Jaringan, solidaritas dan dukungan komunitas membantu partisipasi dan perubahan perilaku.' },
    { id: 'sg_r2_a5', examId, questionId: 'sg_q2', questionLabel: 'Soal 2A', criterion: 'Alasan — Sintesis', weight: 5, expectedAnswer: 'Menghubungkan keterbatasan edukasi konvensional dengan potensi institusi agama pada kasus Widodari. Kerangka mikro/meso/makro diterima.' },
    // B. Potensi peran institusi agama (30)
    { id: 'sg_r2_b1', examId, questionId: 'sg_q2', questionLabel: 'Soal 2B', criterion: 'Peran — Trusted community anchors', weight: 10, expectedAnswer: 'Pihak tepercaya yang menyampaikan pesan gizi, membentuk norma dan memotivasi partisipasi.' },
    { id: 'sg_r2_b2', examId, questionId: 'sg_q2', questionLabel: 'Soal 2B', criterion: 'Peran — Frontline providers / first responders', weight: 10, expectedAnswer: 'Dukungan langsung melalui relawan, edukasi, bantuan pangan dan mobilisasi masyarakat.' },
    { id: 'sg_r2_b3', examId, questionId: 'sg_q2', questionLabel: 'Soal 2B', criterion: 'Peran — Emerging systems actors', weight: 10, expectedAnswer: 'Menjembatani komunitas dengan Puskesmas, Posyandu dan layanan sosial melalui kemitraan, rujukan dan advokasi.' },
    // C. Tiga strategi beserta argumentasi (30)
    { id: 'sg_r2_c1', examId, questionId: 'sg_q2', questionLabel: 'Soal 2C', criterion: 'Strategi 1 — Integrasi pesan gizi (5 ketepatan + 5 argumentasi)', weight: 10, expectedAnswer: 'Puskesmas & tokoh agama menyusun pesan anemia, obesitas & gizi seimbang dalam kegiatan keagamaan/makan bersama. Wajib disertai argumentasi relevan.' },
    { id: 'sg_r2_c2', examId, questionId: 'sg_q2', questionLabel: 'Soal 2C', criterion: 'Strategi 2 — Penguatan kapasitas (5 ketepatan + 5 argumentasi)', weight: 10, expectedAnswer: 'Pelatihan tokoh agama/relawan tentang gizi dan komunikasi perubahan perilaku untuk memanfaatkan jaringan & kurangi miskonsepsi. Wajib argumentasi.' },
    { id: 'sg_r2_c3', examId, questionId: 'sg_q2', questionLabel: 'Soal 2C', criterion: 'Strategi 3 — Kemitraan dengan Puskesmas (5 ketepatan + 5 argumentasi)', weight: 10, expectedAnswer: 'Pembagian peran, kegiatan bersama, rujukan dan evaluasi guna meningkatkan jangkauan/akses/keberlanjutan. Institusi agama melengkapi, bukan menggantikan tenaga kesehatan.' },
    // D. Sistematika (5)
    { id: 'sg_r2_d1', examId, questionId: 'sg_q2', questionLabel: 'Soal 2D', criterion: 'Sistematika dan relevansi kasus Widodari', weight: 5, expectedAnswer: '5 = runtut & relevan; 3 = cukup runtut; 1 = sulit diikuti; 0 = tidak ada jawaban.' },
  ];

  const w1 = rubrics.filter((r) => r.questionId === 'sg_q1').reduce((a, b) => a + b.weight, 0);
  const w2 = rubrics.filter((r) => r.questionId === 'sg_q2').reduce((a, b) => a + b.weight, 0);
  if (w1 !== 100 || w2 !== 100) {
    throw new Error(`Rubric weight mismatch: Soal 1=${w1}, Soal 2=${w2}`);
  }

  const roster = [
    ...KELAS_1.map(([nim, name]) => ({ nim, name, group: 'Kelas 1' })),
    ...KELAS_2.map(([nim, name]) => ({ nim, name, group: 'Kelas 2' })),
  ];

  const exam = {
    id: examId,
    userId: user.id,
    courseName: 'Sosiologi Gizi',
    examName: 'UAS Sosiologi Gizi',
    semester: 'S1 Gizi — Semester 3',
    className: 'Kelas 1 & 2 (147 Mhs)',
    lecturer: user.name,
    minScore: 0,
    maxScore: 100,
    scoringMode: 'rubric_conversion',
    strictness: 'balanced',
    scopeInstruction:
      'Nilai substansi, bukan kesamaan redaksi/panjang tulisan/hafalan istilah. Jangan double-counting gagasan berulang. Skor parsial analisis/peran: 100% tepat lengkap kait kasus; 75% tepat kurang lengkap; 50% deskriptif/sebagian benar; 25% sangat terbatas; 0% kosong/salah. Rekomendasi Soal 1: 5 relevansi + 5 kekonkretan (tanpa wajib argumen panjang). Strategi Soal 2: 5 ketepatan + 5 argumentasi wajib. Sistematika: 5 runtut, 3 cukup, 1 sulit diikuti, 0 kosong. Nilai akhir = (Skor Soal 1 + Skor Soal 2) / 2. Jangan menebak tulisan buram — tandai untuk review dosen. Cocokkan NIM/Nama mahasiswa dengan Daftar Mahasiswa Resmi (147 orang).',
    topics: [
      { id: 'sg_top_1', name: 'Peran Negara dan Institusi Politik (Kasus Kayangan)', activeForGrading: true },
      { id: 'sg_top_2', name: 'Institusi Agama dan Masalah Gizi (Kasus Widodari)', activeForGrading: true },
    ],
    questions: [
      {
        id: 'sg_q1',
        examId,
        questionNumber: '1',
        topic: 'Peran Negara dan Institusi Politik (Kasus Kayangan)',
        questionText:
          'Kasus Kabupaten Kayangan: analisis mengapa stunting dan masalah gizi bersifat politis (bukan cukup dengan PMT & edukasi), jelaskan peran negara dan institusi politik, serta ajukan tiga rekomendasi kebijakan.',
        answerKey:
          'PMT dan edukasi tidak cukup karena ketimpangan akses, masalah lintas sektor, butuh jangka panjang, dan ada pertentangan kepentingan politik/anggaran. Peran negara: regulator, pelayanan publik, redistribusi, koordinasi, komitmen politik, akuntabilitas. 3 rekomendasi: konvergensi, anggaran berkeadilan, komitmen berkelanjutan (alternatif setara diterima). Total maks 100.',
        activeForGrading: true,
      },
      {
        id: 'sg_q2',
        examId,
        questionNumber: '2',
        topic: 'Institusi Agama dan Masalah Gizi (Kasus Widodari)',
        questionText:
          'Kasus Kecamatan Widodari: analisis alasan pelibatan institusi agama, jelaskan potensi perannya dalam masalah gizi, serta ajukan tiga strategi pelibatan beserta argumentasi relevan.',
        answerKey:
          'Alasan: nilai & norma, otoritas & kepercayaan, identitas & keselarasan nilai, modal sosial, dan sintesis keterbatasan edukasi konvensional (kerangka mikro/meso/makro diterima). Peran: trusted community anchors, frontline providers/first responders, emerging systems actors. 3 strategi + argumen: integrasi pesan gizi, penguatan kapasitas, kemitraan dengan Puskesmas. Institusi agama melengkapi, bukan menggantikan nakes. Total maks 100.',
        activeForGrading: true,
      },
    ],
    rubrics,
    gradingPolicyVersion: 'GP-2026-SOSIOLOGI-GIZI-UAS',
    standardLocked: true,
    calibrationSamples: [],
    roster,
    createdAt: now,
    updatedAt: now,
  };

  const existingExam = db.exams.find((e) => e.id === examId);
  const existingSubs = db.submissions.filter((s) => s.examId === examId).length;
  if (existingExam) {
    exam.createdAt = existingExam.createdAt || now;
  }

  db.exams = db.exams.filter((e) => e.id !== examId);
  db.exams.unshift(exam);

  await fs.writeFile(DB_PATH, JSON.stringify(db, null, 2), 'utf8');
  console.log(
    `OK: "${exam.examName}" dipasang ke akun ${user.email} (${user.name}) | ${rubrics.length} rubrik (Soal 1=${w1}, Soal 2=${w2}) | ${roster.length} mahasiswa roster (Kelas 1=${KELAS_1.length}, Kelas 2=${KELAS_2.length}) | ${existingSubs} nilai lama tetap aman.`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
