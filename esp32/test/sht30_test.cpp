// Uji pengolahan data SHT30 tanpa alat: g++ -o t esp32/test/sht30_test.cpp && ./t
#include <cstdio>
#include "../greenhouse_esp32/sht30.h"

int failed = 0;
void check(const char* name, bool ok) {
  printf("%s %s\n", ok ? "LULUS" : "GAGAL", name);
  if (!ok) failed++;
}

int main() {
  const uint8_t sample[2] = {0xBE, 0xEF};
  check("CRC sesuai contoh di datasheet (0xBEEF -> 0x92)", sht30Crc(sample) == 0x92);

  float t = -1, h = -1;
  uint8_t d[6] = {0x6D, 0x3A, 0, 0xAD, 0xD3, 0};
  d[2] = sht30Crc(d);
  d[5] = sht30Crc(d + 3);
  check("data benar diterima", sht30Parse(d, t, h));
  check("suhu sekitar 29.7 C", fabs(t - 29.67) < 0.05);
  check("kelembapan sekitar 67.9 %", fabs(h - 67.9) < 0.05);

  float t2 = 1, h2 = 2;
  d[2] ^= 1;
  check("CRC suhu salah ditolak, nilai lama tidak diubah", !sht30Parse(d, t2, h2) && t2 == 1 && h2 == 2);
  d[2] ^= 1;
  d[4] ^= 0x10;
  check("data kelembapan rusak ditolak", !sht30Parse(d, t2, h2));

  puts(failed ? "Ada tes yang gagal" : "Semua tes lulus");
  return failed ? 1 : 0;
}
