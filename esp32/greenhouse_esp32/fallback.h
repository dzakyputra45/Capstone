#pragma once
#include <math.h>

// Jumlah kegagalan berturut-turut sebelum ESP32 mengambil alih kontrol blower
const int FALLBACK_AFTER_FAILURES = 3;
// Sensor kadang mengirim 0 saat salah baca; samakan dengan batas di server/sensor.js
const float MIN_PLAUSIBLE_TEMP = 5;

// Mengikuti server selama tersambung. Jika server tidak bisa dihubungi,
// blower dikendalikan sendiri memakai ambang terakhir yang diterima.
struct BlowerControl {
  bool fanOn = false;
  float upper = 30;
  float lower = 25;
  int failures = 0;

  void serverOk(bool serverFan, float newUpper, float newLower) {
    failures = 0;
    fanOn = serverFan;
    // Aturan sama dengan server: 15–40°C, selisih minimal 3°C (NaN ikut ditolak)
    if (newLower >= 15 && newUpper <= 40 && newUpper - newLower >= 3) {
      upper = newUpper;
      lower = newLower;
    }
  }

  void serverFailed(float temp) {
    if (failures < FALLBACK_AFTER_FAILURES) failures++;
    if (failures < FALLBACK_AFTER_FAILURES) return;
    if (isnan(temp) || temp < MIN_PLAUSIBLE_TEMP) return;
    if (temp >= upper) fanOn = true;
    else if (temp <= lower) fanOn = false;
  }
};
