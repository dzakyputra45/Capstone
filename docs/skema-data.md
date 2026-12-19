# Skema Data Anggrek Astuti (Anggria)

Data disimpan di **Upstash Redis** (online, di Vercel) atau di satu file JSON (`server/data/db.json`, saat dijalankan di laptop). Keduanya memakai bentuk data yang sama. Redis tidak memakai tabel SQL, jadi setiap "tabel" di bawah adalah kumpulan data di dalam dokumen JSON. Relasinya dijaga oleh kode di `server/services/` dan `server/repositories/`.

Gambar untuk laporan: [erd-akun.png](erd-akun.png), [erd-greenhouse.png](erd-greenhouse.png), dan [penyimpanan.png](penyimpanan.png).

## Diagram relasi (ERD)

### A. Akun dan keamanan

Gambar: [erd-akun.png](erd-akun.png)

```mermaid
erDiagram
    USER ||--o{ SESSION : "masuk dari perangkat"
    USER ||--o{ INVITE : "membuat (owner)"
    INVITE |o--o| USER : "diaktifkan menjadi"
    USER ||--o{ AUDIT_LOG : "melakukan"
    USER ||--o{ FAILED_LOGIN : "ditebak sandinya"

    USER {
        string id PK "u-1, u-1734..."
        string username UK "3-20 huruf kecil"
        string name
        string role "owner | pegawai"
        boolean isActive
        string passwordHash "scrypt, salt acak"
        string photo "data:image, maks 9000 karakter"
        string createdAt
    }
    SESSION {
        string tokenHash PK "SHA-256 dari token"
        string userId FK
        string createdAt
        string expiresAt "1 atau 30 hari"
        string userAgent
    }
    INVITE {
        string token PK "inv_ + 32 hex"
        string name
        string username "dipesan 48 jam"
        string role
        number createdAt
        boolean used
        string usedAt
        string createdBy FK "username owner"
    }
    FAILED_LOGIN {
        string key PK "akun|alamat, alamat, atau akun"
        number count
        number at
        number lockUntil "15 menit"
    }
    AUDIT_LOG {
        string id PK
        string timestamp
        string userEmail FK "username pelaku"
        string action "LOGIN, BLOWER_MODE, ..."
        string details
        string ip
    }
```

### B. Greenhouse dan notifikasi

Gambar: [erd-greenhouse.png](erd-greenhouse.png). Penghubung ke bagian A: `THRESHOLD_SETTINGS.settingsUpdatedBy` berisi username owner yang terakhir mengubah ambang (USER.username).

```mermaid
erDiagram
    DEVICE ||--|| LIVE_STATUS : "mengirim data ke"
    DEVICE ||--o{ DAILY_SUMMARY : "direkap per hari"
    DEVICE ||--o{ CHART_POINT : "satu titik per menit"
    LIVE_STATUS ||--|| BLOWER_STATE : "suhu menentukan"
    THRESHOLD_SETTINGS ||--|| BLOWER_STATE : "mengatur mode otomatis"
    TELEGRAM_CONFIG ||--o{ TELEGRAM_RECIPIENT : "mengirim ke"
    TELEGRAM_CONFIG ||--|| ALERT_COOLDOWN : "dibatasi oleh"

    DEVICE {
        string id PK "gh-node-esp32-01"
        string deviceKey "sec_esp32_ + 32 hex"
        boolean requireDeviceKey
        string lastSeen
        string firmwareVersion
    }
    LIVE_STATUS {
        number temperature
        number humidity
        boolean sensorOk
        boolean espOnline
        number lastDataTimestamp
        number badReadings "salah baca berturut-turut"
        number lastChartMinute
    }
    BLOWER_STATE {
        string mode "auto | manual | timer"
        boolean fanOn
        string timerType "once | cycle"
        number timerOnHours
        number timerOffHours
        boolean timerSafety
        boolean timerRunning
        string timerPhase "nyala | mati"
        number timerRemainingSeconds
        number timerTickedAt
    }
    THRESHOLD_SETTINGS {
        number upperThreshold "blower nyala"
        number lowerThreshold "blower mati"
        number settingsVersion "cegah tabrakan"
        string settingsUpdatedBy FK
        string settingsUpdatedAt
    }
    DAILY_SUMMARY {
        string date PK "YYYY-MM-DD, zona Asia/Jakarta"
        number sumTemp
        number sumHum
        number count
        number maxTemp
        number minTemp
        number heatSpikes
        number blowerOnSeconds
        number blowerCycles
    }
    CHART_POINT {
        number ts PK "waktu, milidetik"
        number t "suhu"
        number h "kelembapan"
        string label "HH:MM"
    }
    TELEGRAM_CONFIG {
        string botToken "tampil tersamar"
        string botUsername
        boolean enabled
        object preferences "fanOn, sensorOff, tempHigh, espOffline"
    }
    TELEGRAM_RECIPIENT {
        string chatId PK
        string label
    }
    ALERT_COOLDOWN {
        number tempHigh "terakhir dikirim"
        number sensorOff "terakhir dikirim"
    }
```

## Kamus data

### USER (akun)
| Kolom | Tipe | Keterangan |
| :-- | :-- | :-- |
| `id` | teks, kunci utama | Dibuat saat akun diaktifkan, misalnya `u-1734...` |
| `username` | teks, unik | 3–20 karakter: huruf kecil, angka, titik, garis. Bisa diganti pemilik akun. |
| `name` | teks | Nama tampilan, maksimal 60 karakter |
| `role` | `owner` / `pegawai` | Owner memakai semua fitur; pegawai hanya monitoring, blower, dan timer |
| `isActive` | ya/tidak | Akun nonaktif tidak bisa masuk dan semua sesinya berakhir |
| `passwordHash` | teks | Hash scrypt dengan salt acak 16 byte. Sandi asli tidak pernah disimpan. |
| `photo` | teks, opsional | Foto profil JPG/PNG/WEBP yang sudah dikecilkan, maksimal 9.000 karakter |
| `createdAt` | tanggal | Waktu akun dibuat |

### SESSION (sesi masuk)
| Kolom | Tipe | Keterangan |
| :-- | :-- | :-- |
| `tokenHash` | teks, kunci utama | SHA-256 dari token. Token asli hanya dipegang browser, jadi data yang bocor tidak bisa dipakai untuk masuk. |
| `userId` | kunci tamu → USER.id | Satu akun bisa punya banyak sesi (HP, laptop) |
| `expiresAt` | tanggal | 30 hari bila "Tetap masuk" dicentang, 1 hari bila tidak. Sesi kedaluwarsa dibuang saat data dibaca. |
| `userAgent` | teks | Jenis browser, maksimal 200 karakter |

### INVITE (undangan pegawai)
| Kolom | Tipe | Keterangan |
| :-- | :-- | :-- |
| `token` | teks, kunci utama | `inv_` + 32 karakter acak, menjadi bagian tautan undangan |
| `username`, `name`, `role` | teks | Data akun yang akan dibuat. Username dipesan selama 48 jam. |
| `createdBy` | kunci tamu → USER.username | Owner yang membuat undangan |
| `used`, `usedAt` | ya/tidak, tanggal | Undangan hanya bisa dipakai sekali; setelah dipakai menjadi satu USER baru |

### FAILED_LOGIN (batas tebakan sandi)
| Kolom | Tipe | Keterangan |
| :-- | :-- | :-- |
| `key` | teks, kunci utama | Tiga jenis: akun+alamat IP (batas 5), alamat IP (batas 20), akun (batas 50) |
| `count`, `at` | angka | Jumlah gagal dalam 15 menit terakhir |
| `lockUntil` | waktu | Terkunci sampai waktu ini. Catatan lama dibuang otomatis, maksimal 1.000 catatan. |

### AUDIT_LOG (log aktivitas)
| Kolom | Tipe | Keterangan |
| :-- | :-- | :-- |
| `id` | teks, kunci utama | `aud-` + waktu + acak |
| `userEmail` | teks → USER.username | Pelaku (nama kolom lama dipertahankan). Tetap tersimpan walau akunnya dihapus. |
| `action` | teks | Misalnya `LOGIN`, `DELETE_USER`, `BLOWER_MODE`, `UPDATE_SETTINGS` |
| `details`, `ip`, `timestamp` | teks | Rincian tindakan, alamat IP, waktu |

Disimpan terpisah sebagai daftar, maksimal 500 catatan terbaru. Owner membacanya per halaman (50, maksimal 100).

### THRESHOLD_SETTINGS (ambang suhu), satu baris
| Kolom | Tipe | Keterangan |
| :-- | :-- | :-- |
| `upperThreshold`, `lowerThreshold` | angka | Mode otomatis: nyala di ambang atas, mati di ambang bawah. Bebas -40 sampai 125 °C (batas sensor SHT30), atas harus lebih besar dari bawah. |
| `settingsVersion` | angka | Naik setiap diubah. Mencegah dua owner menimpa perubahan satu sama lain. |
| `settingsUpdatedBy` | → USER.username | Owner yang terakhir mengubah |

### BLOWER_STATE (status blower), satu baris
Mode (`auto`, `manual`, `timer`), status nyala, dan pengaturan timer (sekali atau berulang, lama nyala 0,5–12 jam, lama mati 0,5–24 jam, pengaman suhu, sisa waktu). Timer dihitung dari waktu yang berlalu, karena server di Vercel tidak menyala terus.

### LIVE_STATUS (bacaan terakhir), satu baris
Suhu, kelembapan, status sensor, status alat (dianggap terputus setelah 45 detik tanpa data), jumlah salah baca berturut-turut (3 kali dianggap sensor gagal), dan menit titik grafik terakhir.

### DEVICE (alat ESP32), satu baris
| Kolom | Tipe | Keterangan |
| :-- | :-- | :-- |
| `deviceKey` | teks | Kunci rahasia yang dikirim ESP32 di header `x-device-key`. Hanya owner yang bisa melihat dan memutarnya. |
| `requireDeviceKey` | ya/tidak | Di Vercel selalu wajib |
| `lastSeen` | tanggal | Terakhir alat mengirim data |

### DAILY_SUMMARY (rekap harian untuk laporan)
| Kolom | Tipe | Keterangan |
| :-- | :-- | :-- |
| `date` | teks, kunci utama | `YYYY-MM-DD` menurut zona waktu Asia/Jakarta |
| `sumTemp`, `sumHum`, `count` | angka | Rata-rata dihitung dari jumlah dibagi `count` |
| `maxTemp`, `minTemp` | angka | Suhu tertinggi dan terendah hari itu |
| `heatSpikes` | angka | Berapa kali suhu melewati ambang atas (paling sering sekali tiap 5 menit) |
| `blowerOnSeconds`, `blowerCycles` | angka | Lama blower menyala dan berapa kali dinyalakan |

Disimpan 800 hari terakhir. Laporan bulanan dan tahunan dihitung dari tabel ini, bukan dari setiap bacaan, supaya ringan.

### CHART_POINT (grafik 24 jam)
Satu titik per menit (`ts`, suhu `t`, kelembapan `h`, label jam). Disimpan terpisah sebagai daftar, maksimal 1.440 titik (24 jam); titik paling lama terbuang otomatis.

### TELEGRAM_CONFIG, TELEGRAM_RECIPIENT, ALERT_COOLDOWN
Token bot (selalu ditampilkan tersamar), daftar penerima (chat ID dan label, tanpa duplikat), pilihan jenis peringatan, dan waktu terakhir peringatan suhu tinggi dan sensor gagal dikirim (paling sering sekali tiap 5 menit).

## Penyimpanan di Redis

| Kunci Redis | Jenis | Isi |
| :-- | :-- | :-- |
| `aa:core` | string (JSON) | USER, SESSION, INVITE, FAILED_LOGIN, THRESHOLD_SETTINGS, BLOWER_STATE, LIVE_STATUS, DEVICE, DAILY_SUMMARY, TELEGRAM_CONFIG, ALERT_COOLDOWN |
| `aa:chart` | list | CHART_POINT, maksimal 1.440 |
| `aa:audit` | list | AUDIT_LOG, terbaru di depan, maksimal 500 |
| `aa:lock` | string, kedaluwarsa 10 detik | Kunci supaya permintaan yang mengubah data diproses satu per satu |

Grafik dan log dipisah dari `aa:core` karena paling sering bertambah: menambah satu titik cukup satu perintah tanpa menulis ulang seluruh data.

**Alur setiap permintaan:** kunci `aa:lock` diambil → `aa:core` dibaca → service memproses → perubahan disimpan (titik grafik dan log ditambahkan ke daftarnya) → kunci dilepas → jawaban dikirim. Di laptop, alurnya sama tetapi memakai satu file `server/data/db.json`.
