/**
 * PENGUMPULAN TUGAS - penghubung GitHub Pages dengan Google Drive
 * 1. Jalankan fungsi setup() satu kali.
 * 2. Deploy > New deployment > Web app
 *    Execute as: Me | Who has access: Anyone
 * 3. Salin URL yang berakhiran /exec ke index.html.
 */

const ZONA = 'Asia/Jakarta';
const MAKS_FILE = 5;
const MAKS_TOTAL_MB = 25;

const HEADER = {
  Tugas: ['Kode', 'Mata Kuliah', 'Judul', 'Deskripsi', 'Tenggat', 'Format', 'Terima Terlambat', 'Aktif', 'Rubrik'],
  Rekap: ['ID', 'Waktu', 'NIM', 'Nama', 'Kelas', 'Kode Tugas', 'Versi', 'Ketepatan', 'Status', 'File', 'Tautan', 'Catatan', 'Nilai', 'Umpan Balik'],
  Mahasiswa: ['NIM', 'Nama', 'Kelas'],
  Pengaturan: ['Nama', 'Isi']
};

/** Jalankan sekali. Aman dijalankan ulang: tidak membuat data ganda. */
function setup() {
  const props = PropertiesService.getScriptProperties();
  if (props.getProperty('SHEET_ID')) {
    Logger.log('Sudah pernah disiapkan: ' + buka_().getUrl());
    return;
  }
  const folder = DriveApp.createFolder('Pengumpulan Tugas Mahasiswa');
  const ss = SpreadsheetApp.create('Rekap Pengumpulan Tugas');
  ss.setSpreadsheetLocale('id_ID');
  ss.setSpreadsheetTimeZone(ZONA);
  DriveApp.getFileById(ss.getId()).moveTo(folder);

  const bawaan = ss.getSheets()[0];
  Object.keys(HEADER).forEach(function (nama) {
    const sh = ss.insertSheet(nama);
    sh.getRange(1, 1, 1, HEADER[nama].length).setValues([HEADER[nama]]).setFontWeight('bold');
    sh.setFrozenRows(1);
  });
  ss.deleteSheet(bawaan);

  ss.getSheetByName('Tugas').getRange('E2:E').setNumberFormat('dd/mm/yyyy hh:mm');
  ss.getSheetByName('Rekap').getRange('B2:B').setNumberFormat('dd/mm/yyyy hh:mm:ss');
  ss.getSheetByName('Mahasiswa').getRange('A2:A').setNumberFormat('@');
  ss.getSheetByName('Pengaturan').getRange('B2:B').setNumberFormat('@');

  const kodeKelas = Utilities.getUuid().slice(0, 6).toUpperCase();
  ss.getSheetByName('Pengaturan').getRange(2, 1, 3, 2).setValues([
    ['Nama Institusi', 'Nama Kampus Anda'],
    ['Kode Kelas', kodeKelas],
    ['Daftar Kelas', '']
  ]);

  const tenggat = new Date(Date.now() + 7 * 24 * 3600 * 1000);
  ss.getSheetByName('Tugas').getRange(2, 1, 1, 9).setValues([[
    'T01', 'Contoh Mata Kuliah', 'Contoh Tugas', 'Ganti baris ini dengan tugas Anda.',
    tenggat, 'pdf, docx', 'YA', 'YA',
    'Ketepatan isi 40; Analisis 30; Struktur 20; Referensi 10'
  ]]);

  props.setProperties({ SHEET_ID: ss.getId(), FOLDER_ID: folder.getId() });
  Logger.log('Spreadsheet: ' + ss.getUrl());
  Logger.log('Folder: ' + folder.getUrl());
  Logger.log('Kode kelas: ' + kodeKelas);
}

/** Daftar tugas aktif untuk halaman web. Rubrik dan kode kelas tidak dikirim. */
function doGet() {
  return balas_(function () {
    const ss = buka_();
    return {
      institusi: pengaturan_(ss, 'Nama Institusi'),
      perluKode: !!pengaturan_(ss, 'Kode Kelas'),
      kelas: daftarKelas_(ss),
      tugas: baris_(ss, 'Tugas').filter(function (t) {
        return t['Kode'] !== '' && ya_(t['Aktif']);
      }).map(function (t) {
        return {
          kode: String(t['Kode']).trim(),
          matkul: String(t['Mata Kuliah']),
          judul: String(t['Judul']),
          deskripsi: String(t['Deskripsi']),
          tenggat: t['Tenggat'] instanceof Date ? t['Tenggat'].toISOString() : null,
          format: format_(t),
          terimaTerlambat: ya_(t['Terima Terlambat'])
        };
      })
    };
  });
}

/** Menerima kiriman mahasiswa. */
function doPost(e) {
  return balas_(function () {
    const d = JSON.parse(e.postData.contents);
    const ss = buka_();
    const kini = new Date();

    const kodeKelas = pengaturan_(ss, 'Kode Kelas');
    if (kodeKelas && bersih_(d.kodeKelas, 50).toUpperCase() !== kodeKelas.toUpperCase()) {
      galat_('Kode kelas salah. Tanyakan kepada dosen Anda.');
    }

    const nim = bersih_(d.nim, 30);
    let nama = bersih_(d.nama, 100);
    let kelas = bersih_(d.kelas, 40);
    if (!/^[A-Za-z0-9.\/-]{3,30}$/.test(nim)) galat_('NIM tidak valid.');
    if (!nama) galat_('Nama wajib diisi.');

    const pilihanKelas = daftarKelas_(ss);
    if (pilihanKelas.length && pilihanKelas.indexOf(kelas) < 0) galat_('Pilih kelas dari daftar yang tersedia.');

    // Jika sheet Mahasiswa diisi, hanya NIM terdaftar yang diterima.
    const daftar = baris_(ss, 'Mahasiswa').filter(function (m) { return m['NIM'] !== ''; });
    if (daftar.length) {
      const m = daftar.filter(function (x) { return String(x['NIM']).trim() === nim; })[0];
      if (!m) galat_('NIM belum terdaftar. Hubungi dosen Anda.');
      nama = String(m['Nama'] || nama);
      kelas = String(m['Kelas'] || kelas);
    }

    const tugas = baris_(ss, 'Tugas').filter(function (t) {
      return String(t['Kode']).trim() === String(d.tugas) && ya_(t['Aktif']);
    })[0];
    if (!tugas) galat_('Tugas tidak ditemukan atau sudah ditutup.');
    const terlambat = tugas['Tenggat'] instanceof Date && kini > tugas['Tenggat'];
    if (terlambat && !ya_(tugas['Terima Terlambat'])) galat_('Tenggat sudah lewat. Tugas ini sudah ditutup.');

    const tautan = bersih_(d.tautan, 500);
    if (tautan && !/^https?:\/\/\S+$/i.test(tautan)) galat_('Tautan harus diawali http:// atau https://');

    const files = Array.isArray(d.files) ? d.files : [];
    if (!files.length) galat_('Lampirkan minimal satu file.');
    if (files.length > MAKS_FILE) galat_('Maksimal ' + MAKS_FILE + ' file.');
    const izin = format_(tugas);
    let total = 0;
    const isi = files.map(function (f) {
      const cocok = /\.([a-z0-9]+)$/i.exec(String(f.nama));
      const ext = cocok ? cocok[1].toLowerCase() : '';
      if (izin.indexOf(ext) < 0) galat_('Format file harus: ' + izin.join(', '));
      const bytes = Utilities.base64Decode(String(f.data));
      if (!bytes.length) galat_('Ada file yang kosong.');
      total += bytes.length;
      return { ext: ext, bytes: bytes };
    });
    if (total > MAKS_TOTAL_MB * 1024 * 1024) galat_('Total ukuran file maksimal ' + MAKS_TOTAL_MB + ' MB.');

    // Kunci hanya saat memesan nomor versi, agar banyak mahasiswa bisa mengunggah bersamaan.
    const kode = String(tugas['Kode']).trim();
    const id = Utilities.getUuid().slice(0, 8).toUpperCase();
    const ketepatan = terlambat ? 'Terlambat' : 'Tepat waktu';
    const rekap = ss.getSheetByName('Rekap');
    let versi, folder;
    const kunci = LockService.getScriptLock();
    kunci.waitLock(30000);
    try {
      versi = 1 + baris_(ss, 'Rekap').filter(function (r) {
        return String(r['NIM']) === nim && String(r['Kode Tugas']) === kode && r['Status'] !== 'Gagal';
      }).length;
      folder = folderTugas_(kode + ' - ' + String(tugas['Judul']));
      rekap.appendRow([
        teks_(id), kini, teks_(nim), teks_(nama), teks_(kelas), teks_(kode), versi,
        ketepatan, 'Mengunggah', '', teks_(tautan), teks_(bersih_(d.catatan, 1000)), '', ''
      ]);
      SpreadsheetApp.flush();
    } finally {
      kunci.releaseLock();
    }

    const dibuat = [];
    try {
      isi.forEach(function (f, i) {
        const namaFile = [nim, nama, kode, 'v' + versi].map(aman_).join('_') +
          (isi.length > 1 ? '_' + (i + 1) : '') + '.' + f.ext;
        dibuat.push(folder.createFile(Utilities.newBlob(f.bytes, mime_(f.ext), namaFile)));
      });
    } catch (err) {
      dibuat.forEach(function (f) { f.setTrashed(true); });
      tandai_(rekap, id, 'Gagal', '');
      throw err;
    }
    tandai_(rekap, id, 'Diterima', dibuat.map(function (f) { return f.getUrl(); }).join('\n'));

    return {
      id: id, nim: nim, nama: nama, tugas: kode + ' - ' + tugas['Judul'], versi: versi,
      ketepatan: ketepatan, waktu: kini.toISOString(),
      files: dibuat.map(function (f) { return f.getName(); })
    };
  });
}

/* ---------- Fungsi bantu ---------- */

function balas_(fn) {
  let hasil;
  try {
    hasil = fn();
    hasil.ok = true;
  } catch (err) {
    if (!err.untukPengguna) console.error(err);
    hasil = {
      ok: false,
      error: err.untukPengguna ? err.message : 'Terjadi gangguan pada server. Coba lagi beberapa saat.'
    };
  }
  return ContentService.createTextOutput(JSON.stringify(hasil)).setMimeType(ContentService.MimeType.JSON);
}

function galat_(pesan) {
  const e = new Error(pesan);
  e.untukPengguna = true;
  throw e;
}

function buka_() {
  const id = PropertiesService.getScriptProperties().getProperty('SHEET_ID');
  if (!id) galat_('Sistem belum disiapkan. Dosen perlu menjalankan setup().');
  return SpreadsheetApp.openById(id);
}

function baris_(ss, nama) {
  const data = ss.getSheetByName(nama).getDataRange().getValues();
  const kepala = data.shift();
  return data.map(function (r) {
    const o = {};
    kepala.forEach(function (k, i) { o[k] = r[i]; });
    return o;
  });
}

function pengaturan_(ss, nama) {
  const b = baris_(ss, 'Pengaturan').filter(function (r) { return r['Nama'] === nama; })[0];
  return b ? String(b['Isi']).trim() : '';
}

/** Pilihan kelas, dipisah koma. Jika kosong, mahasiswa mengetik kelasnya sendiri. */
function daftarKelas_(ss) {
  return pengaturan_(ss, 'Daftar Kelas').split(/[,;\n]+/)
    .map(function (k) { return bersih_(k, 40); }).filter(String);
}

function tandai_(sheet, id, status, file) {
  const sel = sheet.getRange('A:A').createTextFinder(id).matchEntireCell(true).findNext();
  if (sel) sheet.getRange(sel.getRow(), 9, 1, 2).setValues([[status, file]]);
}

function folderTugas_(nama) {
  const induk = DriveApp.getFolderById(PropertiesService.getScriptProperties().getProperty('FOLDER_ID'));
  const ada = induk.getFoldersByName(nama);
  return ada.hasNext() ? ada.next() : induk.createFolder(nama);
}

function format_(t) {
  const f = String(t['Format'] || '').toLowerCase().split(/[\s,;]+/)
    .map(function (x) { return x.replace(/^\./, ''); }).filter(String);
  return f.length ? f : ['pdf', 'docx'];
}

function ya_(v) { return v === true || /^(ya|y|true|1)$/i.test(String(v).trim()); }
function bersih_(v, maks) { return String(v == null ? '' : v).replace(/[\u0000-\u001f]+/g, ' ').trim().slice(0, maks); }
function aman_(v) { return String(v).replace(/[^\p{L}\p{N}-]+/gu, '-').replace(/^-+|-+$/g, ''); }
// Tanda petik mencegah isian mahasiswa dibaca sebagai rumus dan menjaga angka 0 di depan NIM.
function teks_(v) { return v === '' ? '' : "'" + v; }

function mime_(ext) {
  return {
    pdf: 'application/pdf',
    doc: 'application/msword',
    docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png',
    txt: 'text/plain', csv: 'text/csv', zip: 'application/zip'
  }[ext] || 'application/octet-stream';
}
