// Uji logika kontrol cadangan ESP32 di laptop (tanpa perangkat):
//   g++ -std=c++17 esp32/test/fallback_test.cpp -o fallback_test && ./fallback_test
#include <cmath>
#include <cstdio>
#include "../greenhouse_esp32/fallback.h"

static int failed = 0;

static void check(const char* name, bool condition) {
  printf("%s %s\n", condition ? "[LULUS]" : "[GAGAL]", name);
  if (!condition) failed++;
}

static void fail(BlowerControl& c, float temp, int times) {
  for (int i = 0; i < times; i++) c.serverFailed(temp);
}

int main() {
  {
    BlowerControl c;
    check("blower mati saat baru menyala", !c.fanOn);
    c.serverOk(true, 30, 25);
    check("server tersambung: ikuti perintah server", c.fanOn);
  }
  {
    BlowerControl c;
    fail(c, 35, 2);
    check("2 kali gagal: belum mengambil alih", !c.fanOn);
    fail(c, 35, 1);
    check("3 kali gagal dan panas: blower dinyalakan sendiri", c.fanOn);
  }
  {
    BlowerControl c;
    c.serverOk(true, 30, 25);
    fail(c, 27, 3);
    check("suhu di antara ambang: kondisi dipertahankan", c.fanOn);
    fail(c, 25, 1);
    check("suhu mencapai ambang bawah: blower dimatikan", !c.fanOn);
  }
  {
    BlowerControl c;
    c.serverOk(false, 28, 22);
    fail(c, 28, 3);
    check("memakai ambang terakhir dari server", c.fanOn);
  }
  {
    BlowerControl c;
    c.serverOk(false, NAN, NAN);
    c.serverOk(false, 20, 20);
    c.serverOk(false, 20, 25);
    c.serverOk(false, 200, 25);
    check("ambang kosong atau tidak wajar diabaikan", c.upper == 30 && c.lower == 25);
    c.serverOk(false, 12.5, 12);
    check("ambang bebas dari web diterima", c.upper == 12.5f && c.lower == 12);
    c.serverOk(false, 50, -5);
    check("ambang di luar 15-40 diterima", c.upper == 50 && c.lower == -5);
  }
  {
    BlowerControl c;
    fail(c, 35, 2);
    c.serverOk(false, 30, 25);
    fail(c, 35, 2);
    check("hitungan gagal diulang setelah server tersambung", !c.fanOn);
  }
  {
    BlowerControl c;
    c.serverOk(true, 30, 25);
    fail(c, NAN, 5);
    check("sensor gagal saat terputus: kondisi dipertahankan", c.fanOn);
  }

  {
    BlowerControl c;
    c.serverOk(true, 30, 25);
    fail(c, 0, 5);
    check("salah baca 0 derajat saat terputus: blower tidak dimatikan", c.fanOn);
    fail(c, 0.2, 1);
    check("salah baca 0,2 derajat saat terputus: blower tidak dimatikan", c.fanOn);
    fail(c, 16, 1);
    check("suhu sejuk yang wajar tetap mematikan blower", !c.fanOn);
  }

  printf("\n%s\n", failed ? "ADA TES YANG GAGAL" : "Semua tes lulus");
  return failed ? 1 : 0;
}
