# Anggrek Astuti — Greenhouse IoT Monitor & Control

Aplikasi web PWA untuk memantau suhu & kelembapan greenhouse anggrek secara real-time melalui **ESP32** dan mengendalikan sistem **4 unit blower** (Mode Otomatis, Manual, dan Timer), dilengkapi grafik tren 24 jam, kalkulasi VPD agronomi anggrek, laporan rekapitulasi harian/bulanan (ekspor CSV), manajemen pengguna berbasis peran (RBAC), log audit, serta notifikasi **Bot Telegram**.

## Arsitektur Singkat

- **Frontend (`src/`)**: React 19 + TypeScript + Vite + Zustand + Vite PWA.
- **Backend (`server/`)**: Express 5 dengan penyimpanan file JSON (`server/data/db.json`) di komputer sendiri atau Redis (Upstash) di Vercel, autentikasi token sesi (`scrypt`), kontrol akses RBAC (`owner`, `operator`, `pengamat`), serta integrasi Telegram Bot API.
- **Mikrokontroler (`esp32/`)**: Kode ESP32 untuk sensor SHT30 dan relay 4 blower.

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

## Akun Default (Seed Awal)

| Peran | Email | Sandi Awal |
| :--- | :--- | :--- |
| **Owner** | `owner@anggrekastuti.id` | `AnggrekAstuti123!` |
| **Operator** | `budi@anggrekastuti.id` | `AnggrekAstuti123!` |
| **Pengamat** | `siti@anggrekastuti.id` | `AnggrekAstuti123!` |

*(Segera ubah sandi setelah login pertama atau set environment variable `DEFAULT_DEMO_PASSWORD` sebelum inisialisasi awal. Di Vercel, variabel ini wajib diisi: sandi bawaan di atas tidak dipakai.)*

### Lupa Sandi

- **Di laptop server:** buka `http://localhost:3001/lupa-sandi`, isi email dan sandi baru.
- **Di Vercel (owner):** buka `/lupa-sandi`, isi email, **Kunci reset** (nilai `RESET_KEY` di pengaturan Vercel), dan sandi baru. Lima kali salah mengunci halaman ini 15 menit.
- **Pegawai:** owner membuat sandi sementara lewat **Kelola Pengguna → Reset sandi**.

## Deploy ke Vercel

1. Unggah proyek ke GitHub, lalu di vercel.com pilih **Add New → Project** dan impor repositorinya. Framework (Vite) terdeteksi otomatis.
2. Buka tab **Storage**, buat **Upstash Redis** dari Marketplace (pilih region **Singapore**), dan hubungkan ke proyek ini. Pilih paket bayar sesuai pemakaian, karena paket gratis (500 ribu perintah per bulan) tidak cukup. Variabel koneksinya terisi otomatis.
3. Di **Settings → Environment Variables**, isi:

| Variabel | Wajib | Isi |
| :--- | :--- | :--- |
| `DEFAULT_DEMO_PASSWORD` | Ya | 10–32 karakter. Sandi awal untuk akun owner, Budi, dan Siti. |
| `RESET_KEY` | Disarankan | Minimal 16 karakter acak. Dipakai owner untuk lupa sandi dari internet. |
| `CRON_SECRET` | Disarankan | Minimal 16 karakter acak. Mengamankan pengecekan alat offline tiap 15 menit. |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` | Tidak | Bisa juga diisi lewat menu Notifikasi setelah login. |
| `APP_TIMEZONE` | Tidak | Bawaan `Asia/Jakarta`. |

   Membuat teks acak: `node -e "console.log(require('crypto').randomBytes(18).toString('base64url'))"`

4. **Deploy**, lalu buka `https://NAMA-PROYEK.vercel.app/api/state`. Kalau muncul JSON, server berjalan. Masuk dengan `owner@anggrekastuti.id` dan sandi dari `DEFAULT_DEMO_PASSWORD`.
5. Di **Pengaturan → Perangkat IoT**, salin **Kunci Perangkat**. Di Vercel, kunci ini sudah wajib sejak awal.
6. Di `esp32/greenhouse_esp32/secrets.h`, isi `serverUrl` dengan `https://NAMA-PROYEK.vercel.app/api/telemetry` dan `deviceKey` dengan kunci tadi, lalu upload ke ESP32.

### Perbedaan dengan di laptop sendiri

- Tampilan memperbarui data tiap **5 detik** (polling), bukan seketika. ESP32 mengirim data tiap **10 detik**, jadi perintah blower dari web sampai ke alat dalam ≤10 detik dan timer bergeser sampai 10 detik.
- Alat dianggap offline bila tidak mengirim data **45 detik**. Notifikasi Telegram "terputus" muncul saat ada yang membuka aplikasi, atau paling lambat 15 menit kemudian lewat pengecekan terjadwal.
- Sambungan ESP32 ke `https` terenkripsi, tetapi sertifikat server tidak diperiksa oleh ESP32.
- Perkiraan pemakaian Redis: ±1,2 juta perintah per bulan dari ESP32 saja (4 perintah per kiriman), ditambah 1 perintah tiap pembacaan status oleh dashboard yang terbuka. Cek harga terbaru di Upstash.

## Layar Tamu (LCD Greenhouse)

Buka `/tamu`, atau klik **Masuk sebagai tamu** di halaman login. Halaman ini hanya menampilkan suhu, kelembapan, dan status blower, tanpa login dan tanpa tombol kontrol.

## Skrip Pengujian & Build

```bash
npm run lint   # Oxlint check
npm test       # Uji aturan aplikasi (test-rules.ts) dan server (server/*.test.js)
npm run build  # Type-check (tsc -b) + Vite production build
```
