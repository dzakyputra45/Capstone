// Salin file ini menjadi secrets.h (tidak ikut Git), lalu isi nilainya
#pragma once
const char* ssid = "NAMA_WIFI";
const char* password = "PASSWORD_WIFI";
// Di laptop sendiri : "http://IP_LAPTOP:3001/api/telemetry"
// Setelah deploy     : "https://NAMA-PROYEK.vercel.app/api/telemetry"
// Untuk alamat https, sertifikat server tidak diperiksa oleh ESP32. Datanya tetap terenkripsi,
// tetapi orang yang mengendalikan jaringan WiFi bisa menyamar sebagai server.
const char* serverUrl = "http://IP_LAPTOP:3001/api/telemetry";
// Salin dari web: Pengaturan > Perangkat IoT > Kunci Perangkat
const char* deviceKey = "sec_esp32_xxxxxxxxxxxx";
