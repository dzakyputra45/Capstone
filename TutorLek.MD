# 🌿 Panduan Menjalankan Web Greenhouse Anggrek Astuti di Laptop Teman

Hai lek! Ini tutorial paling simpel dan gampang dipahami buat ngejalanin project web **Anggrek Astuti (Monitoring & Kontrol Greenhouse IoT)** di laptop teman kamu dari nol sampai jalan lancar.

---

## 🛠️ 1. Persiapan Awal (Yang Harus Ada di Laptop)

Sebelum mulai, pastikan laptop teman kamu sudah terpasang:
1. **Node.js** (Rekomendasi versi LTS terbaru, v18 atau v20+).
   - Kalau belum punya, download dan install di: [https://nodejs.org](https://nodejs.org) (tinggal klik Next sampai selesai).
   - Cek apakah sudah terpasang dengan buka Terminal / Command Prompt (CMD), ketik:
     ```bash
     node -v
     npm -v
     ```
2. **Folder Project Capstone**
   - Copy folder project `Capstone` ini ke laptop teman kamu (bisa lewat flashdisk, Google Drive, atau Git clone).

---

## 📦 2. Cara Install Dependency (Cuma Sekali Saja)

1. Buka folder project di **Visual Studio Code** atau langsung buka **Terminal / Command Prompt (CMD)** di dalam folder `Capstone`.
2. Jalankan perintah ini untuk mendownload semua modul/pustaka yang dibutuhkan:
   ```bash
   npm install
   ```
3. Tunggu sampai proses download selesai dan muncul tulisan sukses (folder `node_modules` akan otomatis terbuat).

---

## 🚀 3. Cara Menjalankan Aplikasi

Aplikasi ini punya 2 bagian yang saling terhubung:
- **Backend (Server & WebSocket IoT)**: Tempat data sensor ESP32 masuk dan kontrol blower diproses.
- **Frontend (Tampilan Web)**: Halaman dashboard keren yang bisa dibuka di browser.

### Langkah Menjalankan:

#### 🔹 Terminal 1 (Jalankan Server Backend):
Buka terminal baru di folder project, lalu ketik:
```bash
npm run server
```
> **Tanda Berhasil**: Muncul tulisan `[Server] Berjalan di port 3001` dan `[WS] WebSocket server siap`.
> *(Biarkan terminal ini tetap menyala, jangan ditutup).*

#### 🔹 Terminal 2 (Jalankan Tampilan Web Frontend):
Buka terminal baru lagi (klik tanda **+** di VS Code atau buka jendela CMD baru di folder yang sama), lalu ketik:
```bash
npm run dev
```
> **Tanda Berhasil**: Muncul link lokal, biasanya:  
> `Local: http://localhost:5173/`

---

## 🌐 4. Cara Buka & Login ke Web

1. Buka browser (Google Chrome, Microsoft Edge, Mozilla Firefox, dll).
2. Masukkan alamat berikut di address bar:
   ```text
   http://localhost:5173
   ```
3. Kamu akan langsung disambut oleh halaman Login.

### 🔑 Akun Default untuk Masuk:
Form login biasanya sudah terisi otomatis (auto-fill). Jika belum, gunakan akun berikut:

| Peran (Role) | Email | Sandi / Password | Hak Akses |
| :--- | :--- | :--- | :--- |
| **Owner (Pemilik)** | `owner@anggrekastuti.id` | `AnggrekAstuti123!` | Akses penuh: Kontrol blower, ubah ambang batas, lihat rekap, kelola pengguna, audit log |
| **Operator** | `budi@anggrekastuti.id` | `AnggrekAstuti123!` | Akses monitoring, kontrol blower, dan lihat laporan |
| **Pengamat** | `siti@anggrekastuti.id` | `AnggrekAstuti123!` | Hanya bisa melihat data sensor dan status greenhouse |

*(Catatan: Sandi 10–32 karakter).*

---

## 🎮 5. Mau Coba Fitur Tapi Belum Ada Alat ESP32 Fisik? (Mode Simulasi)

Tenang lek! Kalau alat ESP32 fisiknya belum dipasang atau ditinggal di rumah, kamu tetap bisa pamerin semua fitur ke teman/dosen penguji:

1. Masuk ke halaman **Dashboard**.
2. Scroll ke bawah ke bagian **STATUS PERANGKAT IOT**.
3. Klik tombol **"Mode Simulasi"** (tombol pill di pojok kanan kartu).
4. Kamu bisa coba klik:
   - **Simulasi Panas**: Suhu naik di atas 30°C → Blower otomatis berputar dan alarm berbunyi.
   - **Simulasi Normal**: Suhu turun ke suhu aman (misal 26°C) → Blower otomatis mati.
   - **Simulasi Offline**: Untuk menunjukkan sistem ketika sensor belum terbaca / terputus.

---

## 🔌 6. Kalau Mau Dihubungkan ke Alat ESP32 Fisik yang Asli

Jika kamu membawa rangkaian alat ESP32:
1. Pastikan laptop dan ESP32 terhubung ke **jaringan WiFi / Hotspot HP yang sama**.
2. Cek IP laptop kamu di CMD dengan mengetik:
   ```bash
   ipconfig
   ```
   *(Cari bagian IPv4 Address, contohnya `192.168.1.15`).*
3. Di folder `esp32/greenhouse_esp32/`, salin `secrets.example.h` menjadi `secrets.h`.
4. Isi `secrets.h` (file ini tidak ikut Git, jadi password WiFi aman):
   ```cpp
   const char* ssid = "NAMA_WIFI_KAMU";
   const char* password = "PASSWORD_WIFI_KAMU";
   const char* serverUrl = "http://192.168.1.15:3001/api/telemetry"; // Ganti dengan IP laptopmu
   const char* deviceKey = "sec_esp32_xxxxxxxxxxxx"; // Salin dari Pengaturan > Perangkat IoT
   ```
5. Buka `greenhouse_esp32.ino` di Arduino IDE, lalu Upload ke ESP32. Dalam beberapa detik, status di web akan langsung berubah jadi **HIJAU (Online)** dan menampilkan suhu real-time!

> Kalau server atau WiFi terputus, setelah 3 kali gagal kirim ESP32 mengontrol blower sendiri memakai ambang suhu terakhir dari server (awal: nyala 30°C, mati 25°C).

---

## 🛑 7. Cara Mematikan Aplikasi

Jika sudah selesai digunakan:
- Klik di masing-masing terminal (Terminal 1 dan Terminal 2), lalu tekan tombol:
  `Ctrl + C` (lalu ketik `y` jika ditanya konfirmasi).

---

## ❓ 8. Masalah yang Sering Muncul & Solusinya

- **Tulisan "Alat utama belum terhubung" di Header**:  
  Artinya backend belum menerima data dari ESP32 atau server backend belum kamu nyalakan dengan `npm run server`.
- **Port 3001 atau 5173 Error / Already in use**:  
  Tutup terminal lama yang masih berjalan di latar belakang, lalu jalankan ulang.
- **Tampilan kosong / putih**:  
  Coba refresh browser (`Ctrl + F5`) atau pastikan kedua terminal (backend & frontend) berjalan bersamaan.

Selamat mencoba lek! Kalau ada kendala, tinggal tanya aja. 🚀🌱
