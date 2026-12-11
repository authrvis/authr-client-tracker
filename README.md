# AUTHR Client Account Tracker

Tracker relasi klien: siapa yang nilainya paling besar, paling sering running, paling baru, dan siapa yang mulai dorman.

**Cara kerjanya:**

```
Halaman web (GitHub Pages)  ──kata sandi tim──►  Apps Script (penjaga)  ──►  Google Sheet (buku data)
```

- **`index.html`**: halaman web yang dilihat tim, dipajang gratis di GitHub Pages.
- **`Code.gs`**: penjaga yang menempel di Google Sheet. Penjaga hanya mau membaca atau menulis data kalau kata sandinya benar.
- **Google Sheet**: tempat semua data disimpan (tab `Klien`, `Project`, `Pengaturan`).

Setup sekitar 15–20 menit, cukup sekali. Tidak perlu Google Cloud.

---

## Langkah 1 — Buat Google Sheet

1. Buka [sheets.new](https://sheets.new) dengan akun Google kantor.
2. Beri nama **AUTHR Client Tracker DB**.

## Langkah 2 — Pasang penjaga (Apps Script)

1. Di Sheet tadi, klik menu **Extensions → Apps Script**.
2. Hapus semua tulisan di `Code.gs`, lalu *copy–paste* seluruh isi file `Code.gs` dari repo ini.
3. Klik ikon **Save** (gambar disket).

## Langkah 3 — Buat kata sandi tim

1. Di Apps Script, klik **Project Settings** (ikon gerigi di kiri).
2. Scroll ke bawah ke **Script Properties** → **Add script property**:
   - Property: `APP_PASSWORD`
   - Value: kata sandi tim, **minimal 10 karakter**. Contoh: `klien-authr-2027!` (buat sendiri yang lain).
3. Klik **Save script properties**.

## Langkah 4 — Siapkan Sheet

1. Kembali ke **Editor** (ikon `< >` di kiri).
2. Di bagian atas, pilih fungsi **`setup`**, lalu klik **Run**.
3. Muncul permintaan izin: klik **Review permissions** → pilih akunmu → **Advanced** → **Go to … (unsafe)** → **Allow**.
   *(Peringatan "unsafe" itu muncul untuk semua script buatan sendiri. Aman, karena script ini milikmu.)*
4. Cek Sheet: sekarang ada tab **Klien**, **Project**, **Pengaturan**.
5. (Opsional) Pilih fungsi **`isiDataContoh`** → **Run** untuk mengisi 10 klien contoh. Data contoh bisa dihapus nanti dari web.

## Langkah 5 — Buka penjaga untuk web (Deploy)

1. Klik tombol biru **Deploy → New deployment**.
2. Klik ikon gerigi di sebelah "Select type" → pilih **Web app**.
3. Isi:
   - Description: `v1`
   - **Execute as: Me**
   - **Who has access: Anyone**
4. Klik **Deploy**, lalu **copy Web app URL** (berakhiran `/exec`).

Tes: buka URL itu di browser. Kalau muncul tulisan *"AUTHR Client Tracker API aktif."*, berarti berhasil.

> "Anyone" artinya halaman web boleh mengetuk pintu penjaga. Data tetap aman, karena penjaga menolak siapa pun yang tidak membawa kata sandi yang benar.

## Langkah 6 — Pajang halaman di GitHub

1. Buka [github.com/new](https://github.com/new), beri nama repo `authr-client-tracker`, pilih **Public**, lalu **Create repository**.
   *(Public aman: di dalam kode tidak ada kata sandi maupun data. Semuanya ada di Google Sheet.)*
2. Klik **uploading an existing file**, lalu upload `index.html`, `Code.gs`, dan `README.md`. Klik **Commit changes**.
3. Klik file `index.html` → ikon **pensil** (Edit). Di bagian paling atas, isi:

   ```js
   API_URL:   "https://script.google.com/macros/s/XXXX/exec",   // dari Langkah 5
   SHEET_URL: "https://docs.google.com/spreadsheets/d/XXXX/edit" // link Sheet (boleh kosong)
   ```

   Lalu **Commit changes**.
4. Buka **Settings → Pages** (menu kiri):
   - Source: **Deploy from a branch**
   - Branch: **main**, folder **/ (root)** → **Save**
5. Tunggu 1–2 menit. Web aktif di: `https://USERNAME-GITHUB.github.io/authr-client-tracker/`

## Langkah 7 — Coba

1. Buka link web tadi.
2. Isi **nama kamu** dan **kata sandi tim**, lalu klik **Masuk**.
3. Di kiri atas harus ada titik hijau dan tulisan **Tersambung ke Google Sheets**.
4. Tambah satu klien, lalu buka Google Sheet. Klien itu harus muncul di tab `Klien`.

Selesai! Bagikan **link web** dan **kata sandi** ke tim lewat jalur yang aman (misalnya chat pribadi, bukan grup besar).

---

## Pemakaian harian

- **+ Klien / + Project**: isi data lewat form.
- **Klik baris klien**: melihat kontak, link WhatsApp, riwayat project, dan tombol edit.
- **Pengaturan**: ubah batas tier dan batas hari status.
- **Import Excel / Export Excel**: memindahkan data dari dan ke file Excel.
- Nama yang diisi saat masuk tercatat di kolom **Diubah oleh** di Sheet, jadi kelihatan siapa yang terakhir mengubah data.
- Data dimuat ulang otomatis tiap 60 detik.

**Jangan ubah urutan kolom atau kolom ID di Sheet.** Untuk mengubah data, sebaiknya lewat web.

## Keamanan — wajib dibaca

- **Ganti kata sandi** setiap ada anggota tim yang keluar: ubah `APP_PASSWORD` di Script Properties. Semua orang harus masuk lagi dengan kata sandi baru.
- Jangan tempel kata sandi di grup chat besar, email massal, atau di dalam kode GitHub.
- Kalau ada lebih dari 20 kali salah kata sandi, penjaga mengunci semua akses selama 15 menit. Ini untuk menahan orang yang mencoba menebak.
- Centang **"Ingat di browser ini"** hanya di laptop atau HP pribadi, bukan di komputer bersama.

## Mengubah kode Apps Script nanti

Setelah mengedit `Code.gs`: **Deploy → Manage deployments** → ikon pensil → Version: **New version** → **Deploy**. Dengan cara ini URL tetap sama. Jangan pakai "New deployment", karena itu membuat URL baru.

## Kalau ada masalah

| Gejala | Solusi |
|---|---|
| Tulisan "Mode demo" terus muncul | `API_URL` di `index.html` masih kosong atau belum di-commit |
| "Respons server tidak valid" | `API_URL` salah (harus berakhiran `/exec`), atau deployment belum "Who has access: Anyone" |
| "Kata sandi salah" padahal benar | Cek huruf besar/kecil dan spasi di `APP_PASSWORD` |
| "APP_PASSWORD belum diisi" | Isi Script Property `APP_PASSWORD`, minimal 10 karakter |
| "Terlalu banyak percobaan…" | Tunggu 15 menit |
| Perubahan kode Apps Script tidak berefek | Deploy ulang sebagai **New version** (lihat atas) |
| Opsi "Anyone" tidak ada | Admin Google Workspace membatasinya. Minta admin mengizinkan |
