#pragma once
#include <math.h>
#include <stdint.h>

// Pengolahan data mentah sensor SHT30 (tanpa Wire, supaya bisa diuji di laptop)

inline uint8_t sht30Crc(const uint8_t* twoBytes) {
  uint8_t crc = 0xFF;
  for (int i = 0; i < 2; i++) {
    crc ^= twoBytes[i];
    for (int b = 0; b < 8; b++) crc = (crc & 0x80) ? (crc << 1) ^ 0x31 : (crc << 1);
  }
  return crc;
}

// d = 6 byte dari sensor: suhu (2) + CRC, kelembapan (2) + CRC. false jika datanya rusak.
inline bool sht30Parse(const uint8_t d[6], float& t, float& h) {
  if (sht30Crc(d) != d[2] || sht30Crc(d + 3) != d[5]) return false;
  t = -45.0f + 175.0f * (((uint16_t)d[0] << 8) | d[1]) / 65535.0f;
  h = 100.0f * (((uint16_t)d[3] << 8) | d[4]) / 65535.0f;
  return true;
}
