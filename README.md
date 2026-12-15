# Anggrek Astuti — Greenhouse IoT Monitor & Control

Aplikasi web PWA untuk memantau suhu & kelembapan greenhouse anggrek secara real-time melalui **ESP32** dan mengendalikan sistem **4 unit blower** (Mode Otomatis, Manual, dan Timer), dilengkapi grafik tren 24 jam, kalkulasi VPD agronomi anggrek, laporan rekapitulasi harian/bulanan (ekspor CSV), manajemen pengguna berbasis peran (RBAC), log audit, serta notifikasi **Bot Telegram**.

## Arsitektur Singkat

- **Frontend (`src/`)**: React 19 + TypeScript + Vite + Zustand + Vite PWA.
- **Backend (`server/`)**: Express 5 + WebSocket (`ws`) dengan persistensi file JSON (`server/data/db.json`), autentikasi token sesi (`scrypt`), kontrol akses RBAC (`owner`, `operator`, `pengamat`), serta integrasi Telegram Bot API.
- **Mikrokontroler (`esp32/`)**: Kode ESP32 untuk pembacaan sensor DHT11.

## Cara Menjalankan (Development)

1. Install dependensi frontend & backend:
   ```bash
   npm install
   cd server && npm install && cd ..
   ```
2. (Opsional) Salin `server/telegram-config.example.json` menjadi `server/telegram-config.json` jika ingin mengatur Bot Telegram langsung lewat file, atau atur melalui menu **Notifikasi Pribadi** sebagai Owner.
3. Jalankan backend dan frontend di dua terminal terpisah:
   ```bash
   # Terminal 1 (Backend API & WebSocket port 3001)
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
Server backend (`server/index.js`) akan otomatis melayani hasil build statis dari `dist/` bersama API dan WebSocket pada port `3001` (atau `PORT` env).

## Akun Default (Seed Awal)

| Peran | Email | Sandi Default |
| :--- | :--- | :--- |
| **Owner** | `owner@anggrekastuti.id` | `AnggrekAstuti123!` |
| **Operator** | `budi@anggrekastuti.id` | `AnggrekAstuti123!` |
| **Pengamat** | `siti@anggrekastuti.id` | `AnggrekAstuti123!` |

*(Segera ubah sandi setelah login pertama atau set environment variable `DEFAULT_DEMO_PASSWORD` sebelum inisialisasi awal).*

## Layar Tamu (LCD Greenhouse)

Buka `/tamu`, atau klik **Masuk sebagai tamu** di halaman login. Halaman ini hanya menampilkan suhu, kelembapan, dan status blower, tanpa login dan tanpa tombol kontrol.

## Skrip Pengujian & Build

```bash
npm run lint   # Oxlint check
npm test       # Uji validasi skema Zod & RBAC (test-rules.ts)
npm run build  # Type-check (tsc -b) + Vite production build
```
