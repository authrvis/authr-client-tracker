/**
 * AUTHR Client Account Tracker — backend (Google Apps Script)
 *
 * Menyimpan data di Google Sheet tempat script ini menempel:
 *   tab "Klien", tab "Project", tab "Pengaturan".
 * Setiap request wajib membawa kata sandi tim. Tanpa kata sandi yang benar,
 * script tidak membaca maupun mengubah data.
 *
 * Script Property yang wajib diisi (Project Settings > Script Properties):
 *   APP_PASSWORD   kata sandi tim, minimal 10 karakter
 * Ganti kata sandi kapan saja dengan mengubah property ini; semua orang
 * harus masuk lagi dengan kata sandi baru.
 */

const TAB = { clients: 'Klien', projects: 'Project', settings: 'Pengaturan' };

const F = {
  clients: ['id', 'name', 'sektor', 'size', 'picK', 'picRole', 'phone', 'email', 'pic', 'next', 'nextDate', 'note', 'sample', 'updatedAt', 'updatedBy'],
  projects: ['id', 'clientId', 'clientName', 'date', 'name', 'layanan', 'months', 'value', 'status', 'pic', 'note', 'sample', 'updatedAt', 'updatedBy']
};

const HEAD = {
  clients: ['ID', 'Nama Klien', 'Sektor', 'Ukuran', 'PIC Klien', 'Jabatan PIC', 'Telepon', 'Email', 'PIC AUTHR', 'Next Action', 'Tgl Follow-up', 'Catatan', 'Data Contoh', 'Diubah (ms)', 'Diubah oleh'],
  projects: ['ID', 'ID Klien', 'Nama Klien', 'Tanggal Mulai', 'Nama Project', 'Layanan', 'Durasi (bulan)', 'Nilai (Rp)', 'Status', 'PIC AUTHR', 'Catatan', 'Data Contoh', 'Diubah (ms)', 'Diubah oleh']
};

const NUM = { months: true, value: true, updatedAt: true };

const DEF = { plat: 2000000000, gold: 750000000, silv: 250000000, aktif: 90, perlu: 180 };
const DEF_LABEL = {
  plat: 'Tier Platinum: minimal total nilai (Rp)',
  gold: 'Tier Gold: minimal total nilai (Rp)',
  silv: 'Tier Silver: minimal total nilai (Rp), di bawahnya Bronze',
  aktif: 'Aktif: maks. hari sejak project terakhir',
  perlu: 'Perlu disapa: maks. hari, lewat dari ini Dorman'
};

/* ------------------------------------------------------------------ */
/* Web app entry points                                                */
/* ------------------------------------------------------------------ */

function doGet() {
  return ContentService.createTextOutput('AUTHR Client Tracker API aktif.');
}

function doPost(e) {
  let out;
  try {
    const q = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    const user = verify_(q.token, q.who);
    out = handle_(q, user);
  } catch (err) {
    out = { ok: false, error: String((err && err.message) || err), code: (err && err.code) || 'error' };
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

/* ------------------------------------------------------------------ */
/* Login check                                                         */
/* ------------------------------------------------------------------ */

function authErr_(msg) { const e = new Error(msg); e.code = 'auth'; return e; }

function verify_(token, who) {
  const pass = PropertiesService.getScriptProperties().getProperty('APP_PASSWORD');
  if (!pass || pass.length < 10) throw new Error('APP_PASSWORD belum diisi (minimal 10 karakter) di Script Properties.');
  const cache = CacheService.getScriptCache();
  const fails = Number(cache.get('fails') || 0);
  if (fails >= 20) throw authErr_('Terlalu banyak percobaan kata sandi salah. Coba lagi 15 menit lagi.');
  if (!token || !same_(String(token), pass)) {
    cache.put('fails', String(fails + 1), 900);
    throw authErr_('Kata sandi salah.');
  }
  const name = String(who || '').trim().slice(0, 60) || 'tim';
  return { email: name, name: name };
}

function same_(a, b) {
  const h = function (x) { return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, x); };
  const x = h(a), y = h(b);
  let d = 0;
  for (let i = 0; i < x.length; i++) d |= x[i] ^ y[i];
  return d === 0;
}

/* ------------------------------------------------------------------ */
/* Actions                                                             */
/* ------------------------------------------------------------------ */

function handle_(q, user) {
  if (q.action === 'list') {
    return { ok: true, user: user, clients: readAll_('clients'), projects: readAll_('projects'), settings: readSettings_() };
  }
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const now = Date.now();
    const stamp = function (o) { o.updatedAt = now; o.updatedBy = user.email; return o; };
    switch (q.action) {
      case 'saveClient': {
        const it = clean_('clients', q.item);
        if (!it.id || !it.name.trim()) throw new Error('Nama klien wajib diisi.');
        const cs = readAll_('clients');
        const dup = cs.some(function (c) { return c.id !== it.id && c.name.trim().toLowerCase() === it.name.trim().toLowerCase(); });
        if (dup) throw new Error('Klien dengan nama ini sudah ada.');
        upsert_(cs, stamp(it));
        writeAll_('clients', cs);
        const ps = readAll_('projects');
        let changed = false;
        ps.forEach(function (p) { if (p.clientId === it.id && p.clientName !== it.name) { p.clientName = it.name; changed = true; } });
        if (changed) writeAll_('projects', ps);
        break;
      }
      case 'saveProject': {
        const it = clean_('projects', q.item);
        if (!it.id || !it.clientId || !it.name || !it.date) throw new Error('Data project belum lengkap.');
        const c = readAll_('clients').filter(function (x) { return x.id === it.clientId; })[0];
        if (!c) throw new Error('Klien untuk project ini tidak ditemukan.');
        it.clientName = c.name;
        const ps = readAll_('projects');
        upsert_(ps, stamp(it));
        writeAll_('projects', ps);
        break;
      }
      case 'deleteClient': {
        writeAll_('clients', readAll_('clients').filter(function (c) { return c.id !== q.id; }));
        writeAll_('projects', readAll_('projects').filter(function (p) { return p.clientId !== q.id; }));
        break;
      }
      case 'deleteProject':
        writeAll_('projects', readAll_('projects').filter(function (p) { return p.id !== q.id; }));
        break;
      case 'saveSettings':
        writeSettings_(q.settings);
        break;
      case 'clearSample': {
        const keep = readAll_('clients').filter(function (c) { return !c.sample; });
        const ids = {};
        keep.forEach(function (c) { ids[c.id] = true; });
        writeAll_('clients', keep);
        writeAll_('projects', readAll_('projects').filter(function (p) { return !p.sample && ids[p.clientId]; }));
        break;
      }
      case 'bulk':
        bulk_(q.clients || [], q.projects || [], stamp);
        break;
      default:
        throw new Error('Aksi tidak dikenal: ' + q.action);
    }
    SpreadsheetApp.flush();
    return { ok: true };
  } finally {
    lock.releaseLock();
  }
}

function bulk_(clients, projects, stamp) {
  const cs = readAll_('clients'), ps = readAll_('projects');
  clients.forEach(function (c) { const it = clean_('clients', c); if (it.id && it.name) upsert_(cs, stamp(it)); });
  const names = {};
  cs.forEach(function (c) { names[c.id] = c.name; });
  projects.forEach(function (p) {
    const it = clean_('projects', p);
    if (!it.id || !names[it.clientId]) return;
    it.clientName = names[it.clientId];
    upsert_(ps, stamp(it));
  });
  writeAll_('clients', cs);
  writeAll_('projects', ps);
}

/* ------------------------------------------------------------------ */
/* Sheet storage                                                       */
/* ------------------------------------------------------------------ */

function sheet_(k) {
  const ss = SpreadsheetApp.getActive();
  let sh = ss.getSheetByName(TAB[k]);
  if (!sh) sh = ss.insertSheet(TAB[k]);
  if (sh.getLastRow() === 0) {
    sh.getRange(1, 1, 1, HEAD[k].length).setValues([HEAD[k]]).setFontWeight('bold').setBackground('#f3f3f3');
    sh.setFrozenRows(1);
    F[k].forEach(function (f, i) {
      const col = sh.getRange(1, i + 1, sh.getMaxRows(), 1);
      if (f === 'value') col.setNumberFormat('#,##0');
      else if (f === 'months' || f === 'updatedAt') col.setNumberFormat('0');
      else if (f !== 'sample') col.setNumberFormat('@');
    });
  }
  return sh;
}

function readAll_(k) {
  const sh = sheet_(k), n = sh.getLastRow() - 1;
  if (n < 1) return [];
  const tz = Session.getScriptTimeZone();
  return sh.getRange(2, 1, n, F[k].length).getValues()
    .filter(function (r) { return r[0] !== ''; })
    .map(function (r) {
      const o = {};
      F[k].forEach(function (f, i) {
        let v = r[i];
        if (v instanceof Date) v = Utilities.formatDate(v, tz, 'yyyy-MM-dd');
        if (NUM[f]) v = Number(v) || 0;
        else if (f === 'sample') v = (v === true || String(v).toUpperCase() === 'TRUE');
        else v = v == null ? '' : String(v).replace(/^'/, '');
        o[f] = v;
      });
      return o;
    });
}

function writeAll_(k, arr) {
  const sh = sheet_(k), w = F[k].length, old = Math.max(sh.getLastRow() - 1, 0);
  if (old) sh.getRange(2, 1, old, w).clearContent();
  if (!arr.length) return;
  const rows = arr.map(function (o) {
    return F[k].map(function (f) {
      if (f === 'sample') return o.sample ? true : '';
      const v = o[f];
      if (v == null) return '';
      if (typeof v === 'string' && /^[=+\-@]/.test(v)) return "'" + v; // cegah teks dibaca sebagai rumus
      return v;
    });
  });
  sh.getRange(2, 1, rows.length, w).setValues(rows);
}

function clean_(k, o) {
  o = o || {};
  const r = {};
  F[k].forEach(function (f) {
    let v = o[f];
    if (NUM[f]) v = Number(v) || 0;
    else if (f === 'sample') v = !!v;
    else {
      v = v == null ? '' : String(v).slice(0, 2000);
    }
    r[f] = v;
  });
  return r;
}

function upsert_(arr, it) {
  for (let i = 0; i < arr.length; i++) if (arr[i].id === it.id) { arr[i] = it; return; }
  arr.push(it);
}

function settingsSheet_() {
  const ss = SpreadsheetApp.getActive();
  let sh = ss.getSheetByName(TAB.settings);
  if (!sh) sh = ss.insertSheet(TAB.settings);
  if (sh.getLastRow() === 0) {
    sh.getRange(1, 1, 1, 3).setValues([['Kunci', 'Nilai', 'Keterangan']]).setFontWeight('bold').setBackground('#f3f3f3');
    sh.getRange(2, 1, 5, 3).setValues(Object.keys(DEF).map(function (k) { return [k, DEF[k], DEF_LABEL[k]]; }));
    sh.getRange(2, 2, 5, 1).setNumberFormat('#,##0');
  }
  return sh;
}

function readSettings_() {
  const v = settingsSheet_().getRange(2, 1, 5, 2).getValues();
  const o = {};
  Object.keys(DEF).forEach(function (k) { o[k] = DEF[k]; });
  v.forEach(function (r) { if (r[0] in DEF && r[1] !== '') o[r[0]] = Number(r[1]) || DEF[r[0]]; });
  return o;
}

function writeSettings_(s) {
  const o = {};
  Object.keys(DEF).forEach(function (k) { o[k] = Number(s && s[k]) || DEF[k]; });
  if (!(o.plat > o.gold && o.gold > o.silv && o.perlu > o.aktif)) throw new Error('Pengaturan tidak valid.');
  settingsSheet_().getRange(2, 1, 5, 2).setValues(Object.keys(DEF).map(function (k) { return [k, o[k]]; }));
}

/* ------------------------------------------------------------------ */
/* Jalankan sekali dari editor                                         */
/* ------------------------------------------------------------------ */

/** Membuat tab Klien, Project, Pengaturan dan mengecek Script Properties. */
function setup() {
  sheet_('clients');
  sheet_('projects');
  settingsSheet_();
  const pw = PropertiesService.getScriptProperties().getProperty('APP_PASSWORD') || '';
  Logger.log('Tab siap. APP_PASSWORD: ' + (pw.length >= 10 ? 'OK' : 'BELUM DIISI / kurang dari 10 karakter'));
}

/** Opsional: mengisi 10 klien contoh. Bisa dihapus dari web lewat tombol "Hapus data contoh". */
function isiDataContoh() {
  const C = [
    ['s_c01', 'Asuransi Kilo', 'Asuransi', 'Besar', 'Rina Hartono', 'Head of Corporate Communication', '0812-0000-0001', 'Dewi', 'Tawarkan monitoring pasca-krisis', '2026-12-17'],
    ['s_c02', 'Bank Alpha', 'Bank', 'Enterprise', 'Budi Santoso', 'Corporate Secretary', '0812-0000-0002', 'Dewi', 'Siapkan proposal perpanjangan kontrak 2027', '2026-12-20'],
    ['s_c03', 'Bank Bravo', 'Bank', 'Enterprise', 'Sari Wijaya', 'Head of Brand', '0812-0000-0003', 'Raka', 'Ajak ngopi + share insight tren isu perbankan', '2026-12-15'],
    ['s_c04', 'Bank Charlie', 'Bank', 'Besar', 'Andi Pratama', 'VP Marketing', '0812-0000-0004', 'Raka', 'Kirim ringkasan tren sentimen gratis sebagai sapaan', '2026-12-18'],
    ['s_c05', 'Bank Delta Syariah', 'Bank', 'Menengah', 'Fajar Nugroho', 'Kepala Divisi Komunikasi', '0812-0000-0005', 'Dewi', 'Check-in kebutuhan & budget 2027', '2027-01-08'],
    ['s_c06', 'Bank Juliet Daerah', 'Bank', 'Menengah', 'Lestari Putri', 'Sekretaris Perusahaan', '0812-0000-0006', 'Raka', 'Follow up keputusan proposal', '2026-12-12'],
    ['s_c07', 'BUMN Foxtrot', 'BUMN', 'Enterprise', 'Hendra Kusuma', 'VP Corporate Communication', '0812-0000-0007', 'Bima', 'Reconnect via PIC baru (PIC lama pindah)', '2027-01-15'],
    ['s_c08', 'Fintech Echo', 'Fintech', 'Menengah', 'Nadia Ramadhani', 'Head of PR', '0812-0000-0008', 'Bima', 'Upsell ke paket monitoring tahunan', '2027-01-10'],
    ['s_c09', 'Instansi Golf', 'Pemerintah', 'Besar', 'Yusuf Hidayat', 'Kepala Biro Humas', '0812-0000-0009', 'Raka', 'Review progres project berjalan', '2026-12-14'],
    ['s_c10', 'PT Indigo Retail', 'Korporasi', 'Kecil', 'Maya Sari', 'Brand Manager', '0812-0000-0010', 'Bima', 'Kirim case study + newsletter kuartalan', '2027-01-20']
  ].map(function (r) { return { id: r[0], name: r[1], sektor: r[2], size: r[3], picK: r[4], picRole: r[5], phone: r[6], pic: r[7], next: r[8], nextDate: r[9], sample: true }; });
  const P = [
    ['s_c02', '2024-02-05', 'Monitoring Sentimen Brand Q1', 'Sentiment Monitoring', 3, 450e6, 'Selesai'],
    ['s_c03', '2024-05-12', 'Penanganan Krisis Isu Layanan', 'Crisis Management', 4, 1500e6, 'Selesai'],
    ['s_c02', '2024-07-15', 'Crisis Handling Isu Kebocoran Data', 'Crisis Management', 2, 850e6, 'Selesai'],
    ['s_c07', '2024-09-09', 'Amplifikasi Program CSR', 'Narrative Amplification', 3, 700e6, 'Selesai'],
    ['s_c04', '2025-01-20', 'Monitoring Sentimen Produk KPR', 'Sentiment Monitoring', 3, 250e6, 'Selesai'],
    ['s_c03', '2025-03-03', 'Pemetaan SNA Akun Penyebar Hoaks', 'SNA / OSINT', 2, 900e6, 'Selesai'],
    ['s_c02', '2025-03-10', 'Laporan Intelijen Kompetitor', 'Intelligence Report', 1, 300e6, 'Selesai'],
    ['s_c04', '2025-06-15', 'Laporan Intelijen Isu Merger', 'Intelligence Report', 1, 200e6, 'Selesai'],
    ['s_c07', '2025-08-18', 'Social Media Ops HUT Perusahaan', 'Social Media Ops', 2, 500e6, 'Selesai'],
    ['s_c02', '2025-09-01', 'Monitoring Sentimen Tahunan', 'Sentiment Monitoring', 12, 1200e6, 'Selesai'],
    ['s_c03', '2025-10-01', 'Laporan Intelijen Regulasi', 'Intelligence Report', 2, 400e6, 'Batal'],
    ['s_c05', '2025-11-10', 'Laporan Intelijen Isu Fraud', 'Intelligence Report', 1, 120e6, 'Selesai'],
    ['s_c10', '2025-12-01', 'Monitoring Sentimen Promo Akhir Tahun', 'Sentiment Monitoring', 1, 90e6, 'Selesai'],
    ['s_c08', '2026-02-01', 'Monitoring Sentimen Peluncuran App', 'Sentiment Monitoring', 2, 180e6, 'Selesai'],
    ['s_c09', '2026-03-01', 'Pemetaan SNA Narasi Kebijakan', 'SNA / OSINT', 3, 400e6, 'Selesai'],
    ['s_c04', '2026-07-14', 'Social Media Ops Kampanye Tabungan', 'Social Media Ops', 3, 350e6, 'Selesai'],
    ['s_c01', '2026-08-10', 'Crisis Handling Klaim Viral', 'Crisis Management', 1, 280e6, 'Selesai'],
    ['s_c08', '2026-09-15', 'Crisis Handling Isu Penagihan', 'Crisis Management', 1, 220e6, 'Selesai'],
    ['s_c02', '2026-10-20', 'Amplifikasi Kampanye HUT', 'Narrative Amplification', 3, 600e6, 'Berjalan'],
    ['s_c09', '2026-11-05', 'Laporan Intelijen Bulanan', 'Intelligence Report', 6, 350e6, 'Berjalan'],
    ['s_c06', '2026-11-25', 'Proposal Monitoring Sentimen 2027', 'Sentiment Monitoring', 12, 300e6, 'Pitching']
  ].map(function (r, i) { return { id: 's_p' + (i + 1), clientId: r[0], date: r[1], name: r[2], layanan: r[3], months: r[4], value: r[5], status: r[6], sample: true }; });
  setup();
  const now = Date.now();
  bulk_(C, P, function (o) { o.updatedAt = now; o.updatedBy = 'data contoh'; return o; });
  Logger.log('Data contoh terisi: ' + C.length + ' klien, ' + P.length + ' project.');
}
