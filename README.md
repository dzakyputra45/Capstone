# Anggrek Astuti — Greenhouse IoT Monitor & Control

Aplikasi web PWA untuk memantau suhu & kelembapan greenhouse anggrek secara real-time melalui **ESP32** dan mengendalikan sistem **4 unit blower** (Mode Otomatis, Manual, dan Timer), dilengkapi grafik tren 24 jam, laporan rekapitulasi harian/bulanan (ekspor CSV), manajemen pengguna berbasis peran (RBAC), log audit, serta notifikasi **Bot Telegram**.

## Arsitektur Singkat

- **Frontend (`src/`)**: React 19 + TypeScript + Vite + Zustand + Vite PWA.
- **Backend (`server/`)**: Express 5 dengan penyimpanan file JSON (`server/data/db.json`) di komputer sendiri atau Redis (Upstash) di Vercel, autentikasi token sesi (`scrypt`), kontrol akses RBAC (`owner`, `pegawai`), serta integrasi Telegram Bot API.
- **Mikrokontroler (`esp32/`)**: Kode ESP32 untuk sensor SHT30 dan relay 4 blower.

### Lapisan server

| Folder | Lapisan | Isi |
| :--- | :--- | :--- |
| `server/routes/` | Presentation | Membaca permintaan HTTP, memanggil service, mengirim jawaban. Tanpa aturan bisnis. |
| `server/middleware/` | Presentation | Cek login dan peran, kunci perangkat ESP32, memuat dan menyimpan data per permintaan. |
| `server/services/` | Business logic | Blower (otomatis, manual, timer, data ESP32), akun, pengguna, perangkat, log, laporan, notifikasi. |
| `server/domain/` | Business rules | Aturan murni tanpa data: timer, ambang, saringan sensor, perhitungan laporan, batas tebakan sandi. |
| `server/repositories/` | Data access | Penyimpanan file JSON atau Redis, bentuk data, dan data milik satu permintaan. |
| `server/lib/` | Pendukung | Keamanan (hash, header), jam zona waktu, folder dasar, klien Telegram. |

`server/app.js` menyusun semuanya, `server/config.js` membaca semua environment variable, dan `server/index.js` menjalankan server. Service mengembalikan `{ status, body }` dan tidak menyentuh `req`/`res`.

### Lapisan tampilan

`src/features/*` berisi halaman dan komponen (presentation), `src/features/dashboard/state/` menyimpan status dan aturan tampilan, `src/lib/api.ts` satu-satunya pintu ke server, dan `src/lib/config.ts` satu-satunya sumber alamat. Nama peran hanya ditulis di `src/lib/schemas.ts` (frontend) dan `server/repositories/store.js` (server).

## Cara Menjalankan (Development)

1. Install dependensi frontend & backend:
   ```bash
   npm install
   cd server && npm install && cd ..
   ```
2. (Opsional) Salin `server/telegram-config.example.json` menjadi `server/telegram-config.json` jika ingin mengatur Bot Telegram langsung lewat file, atau atur melalui menu **Notifikasi Pribadi** sebagai Owner.
3. Jalankan backend dan frontend di dua terminal terpisah:
   ```bash
   # Terminal 1 (Backend API port 3001)
   npm run server

   # Terminal 2 (Frontend Vite port 5173)
   npm run dev
   ```
4. Buka `http://localhost:5173` di browser.

## Mode Produksi (Satu Server)

```bash
npm run build
npm start
```
Server backend (`server/index.js`) akan otomatis melayani hasil build statis dari `dist/` bersama API pada port `3001` (atau `PORT` env).

### Dipasang di subfolder

Aplikasi bisa dipasang di folder, misalnya `https://domain.ac.id/anggria/`. Isi nama folder yang sama untuk build dan server:

```bash
VITE_BASE_PATH=anggria npm run build
BASE_PATH=anggria npm start
```

Tulis nama folder tanpa garis miring (`anggria`). Git Bash di Windows mengubah `/anggria/` menjadi alamat folder Windows. Tanpa kedua variabel ini, aplikasi berjalan di akar domain seperti biasa. ESP32 lalu mengirim ke `http://ALAMAT/anggria/api/telemetry` (atur di `secrets.h`).

Semua alamat API, gambar, dan tautan di frontend diambil dari `src/lib/config.ts`. Jangan menulis `/api/...` atau `/logo.png` langsung di komponen.

## Akun Pertama

Saat database masih kosong, server membuat satu akun dengan username `owner`. Tidak ada sandi tetap yang tertulis di kode:

- Kalau `DEFAULT_DEMO_PASSWORD` diisi (10–32 karakter, di file `.env`; lihat `.env.example`), sandi itu yang dipakai.
- Kalau kosong, server di laptop membuat sandi acak dan menampilkannya **sekali** di terminal saat akun dibuat. Catat, lalu ganti setelah masuk.
- Di Vercel, `DEFAULT_DEMO_PASSWORD` wajib diisi bila database online masih kosong.

Akun pegawai dibuat owner lewat **Kelola Pengguna → Undang Pegawai**. Pegawai bisa mengendalikan blower dan timer, tetapi tidak bisa mengubah ambang atau mengelola akun.

Setiap akun bisa mengganti username dan sandinya sendiri lewat menu **Akun**.

### Lupa Sandi

- **Di laptop server:** buka `http://localhost:3001/lupa-sandi`, isi username dan sandi baru.
- **Di Vercel (owner):** buka `/lupa-sandi`, isi username, **Kunci reset** (nilai `RESET_KEY` di pengaturan Vercel), dan sandi baru. Lima kali salah mengunci halaman ini 15 menit.
- **Pegawai:** owner membuat sandi sementara lewat **Kelola Pengguna → Reset sandi**.

## Deploy ke Vercel

**Sebelum mulai**, di aplikasi lokal: pastikan semua akun memakai sandi yang kuat, lalu ganti token bot Telegram lewat `/revoke` di @BotFather dan simpan token barunya di menu Notifikasi.

1. **Buat proyek.** Di vercel.com pilih **Add New → Project**, lalu impor repositori ini. Deploy pertama akan menampilkan pesan "Database belum dihubungkan"; itu wajar.
2. **Buat database.** Buka tab **Storage**, buat **Upstash Redis** (region **Singapore**), dan sambungkan ke proyek **hanya untuk environment Production**, supaya deploy percobaan tidak mengubah data asli. Paket gratis (500 ribu perintah per bulan) tidak cukup; pilih bayar sesuai pemakaian.
3. **Isi Settings → Environment Variables**, juga hanya untuk Production:

| Variabel | Wajib | Isi |
| :--- | :--- | :--- |
| `RESET_KEY` | Disarankan | Minimal 16 karakter acak. Dipakai owner untuk lupa sandi dari internet. |
| `CRON_SECRET` | Disarankan | Minimal 16 karakter acak. Mengamankan pengecekan alat offline tiap 15 menit. |
| `DEFAULT_DEMO_PASSWORD` | Hanya jika data lokal tidak dipindah | 10–32 karakter. Sandi awal untuk satu akun `owner`. |
| `APP_TIMEZONE` | Tidak | Bawaan `Asia/Jakarta`. |

   Membuat teks acak: `node -e "console.log(require('crypto').randomBytes(18).toString('base64url'))"`

4. **Pindahkan data dari laptop.** Salin `.env.example` menjadi `.env.local`, isi dari tab Storage di Vercel, lalu:
   ```bash
   npm run data:periksa   # memeriksa saja, tidak mengirim apa pun
   npm run data:kirim     # mengirim; tidak pernah menimpa database yang sudah berisi
   ```
   Akun, sandi, ambang, laporan, grafik, log, dan pengaturan Telegram ikut pindah. Semua orang perlu masuk ulang.
5. **Deploy ulang**, lalu buka `https://NAMA-PROYEK.vercel.app/api/state`. Kalau muncul JSON berisi suhu, server berjalan.
6. **ESP32:** di `esp32/greenhouse_esp32/secrets.h`, ganti `serverUrl` menjadi `https://NAMA-PROYEK.vercel.app/api/telemetry` lalu upload. Kunci alatnya tetap sama.

Cadangkan data online sesekali dengan `npm run data:unduh` (tersimpan di `server/data/`, tidak ikut Git).

### Keamanan

- Di Vercel, kunci alat ESP32 selalu wajib dan sandi bawaan selalu ditolak.
- Sandi dan token masuk hanya disimpan sebagai hash. Tebakan sandi dikunci 15 menit setelah 5 kali salah dari alamat yang sama.
- `server/security.test.js` mencoba hal yang seharusnya ditolak. Jalankan `npm test` setiap kali mengubah server.

### Perbedaan dengan di laptop sendiri

- Tampilan memperbarui data tiap **5 detik** (polling), bukan seketika. ESP32 mengirim data tiap **10 detik**, jadi perintah blower dari web sampai ke alat dalam ≤10 detik dan timer bergeser sampai 10 detik.
- Alat dianggap offline bila tidak mengirim data **45 detik**. Notifikasi Telegram "terputus" muncul saat ada yang membuka aplikasi, atau paling lambat 15 menit kemudian lewat pengecekan terjadwal.
- Sambungan ESP32 ke `https` terenkripsi, tetapi sertifikat server tidak diperiksa oleh ESP32.
- Perkiraan pemakaian Redis: ±1,2 juta perintah per bulan dari ESP32 saja (4 perintah per kiriman), ditambah 1 perintah tiap pembacaan status oleh dashboard yang terbuka. Cek harga terbaru di Upstash.

## Layar Tamu (LCD Greenhouse)

Buka `/tamu`, atau klik **Masuk sebagai tamu** di halaman login. Halaman ini hanya menampilkan suhu, kelembapan, dan status blower, tanpa login dan tanpa tombol kontrol.

## Skrip Pengujian & Build

```bash
npm run lint     # Oxlint check
npm test         # Uji aturan aplikasi (test-rules.ts) dan server (server/**/*.test.js)
npm run build    # Type-check (tsc -b) + Vite production build
npm run pentest  # Pentest otomatis OWASP Top 10, hasilnya di docs/pentest/hasil-pentest.md
```

Tes server menyalakan server sungguhan dengan data sementara (`server/test-server.js`) dan mencakup skenario SOP: login, tambah, ubah, hapus data, validasi akses (`server/crud.test.js`), alur blower (`server/blower.test.js`), dan percobaan serangan (`server/security.test.js`). Pentest menyerang server uji lokal, lalu hanya memeriksa secara pasif web online.
