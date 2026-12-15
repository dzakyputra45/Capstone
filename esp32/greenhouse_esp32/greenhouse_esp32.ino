#include <WiFi.h>
#include <HTTPClient.h>
#include <WiFiClientSecure.h>
#include <Wire.h>
#include "fallback.h"
#include "sht30.h"
// WiFi, alamat server, dan kunci perangkat (lihat secrets.example.h)
#include "secrets.h"

// Sensor SHT30: VCC -> 3V3, GND -> GND, SDA -> D23, SCL -> D22
#define SDA_PIN 23
#define SCL_PIN 22

// Relay 4 blower: IN1 -> D33, IN2 -> D32, IN3 -> D25, IN4 -> D26
const uint8_t RELAY_PINS[4] = {33, 32, 25, 26};
// Banyak modul relay aktif saat LOW; ubah ke false jika relay Anda aktif saat HIGH
#define RELAY_ACTIVE_LOW true

// Selang kirim data ke server. Di internet, jangan terlalu rapat: tiap kiriman adalah satu
// permintaan ke server. Perintah blower dari web juga baru sampai pada kiriman berikutnya.
const unsigned long SEND_INTERVAL_MS = 10000;

BlowerControl blower;

// Keempat blower selalu menyala dan mati bersama, sama seperti di web
void setBlowerRelay(bool fanOn) {
  bool high = RELAY_ACTIVE_LOW ? !fanOn : fanOn;
  for (uint8_t pin : RELAY_PINS) digitalWrite(pin, high ? HIGH : LOW);
}

// Alamat SHT30 bisa 0x44 atau 0x45 tergantung modulnya
bool readSHT30At(uint8_t addr, float& t, float& h) {
  Wire.beginTransmission(addr);
  Wire.write(0x24);
  Wire.write(0x00);
  if (Wire.endTransmission() != 0) return false;
  delay(20);
  if (Wire.requestFrom(addr, (uint8_t)6) != 6) return false;
  uint8_t d[6];
  for (int i = 0; i < 6; i++) d[i] = Wire.read();
  return sht30Parse(d, t, h);
}

bool readSensor(float& t, float& h) {
  return readSHT30At(0x44, t, h) || readSHT30At(0x45, t, h);
}

// Ambil angka dari respons JSON; NAN jika kuncinya tidak ada
float readNumber(const String& json, const char* key) {
  int at = json.indexOf(key);
  if (at == -1) return NAN;
  return json.substring(at + strlen(key)).toFloat();
}

void connectWiFi() {
  if (WiFi.status() == WL_CONNECTED) return;
  Serial.print("Menghubungkan ke WiFi ");
  Serial.println(ssid);
  WiFi.begin(ssid, password);

  int tries = 0;
  while (WiFi.status() != WL_CONNECTED && tries < 20) {
    delay(500);
    Serial.print(".");
    tries++;
  }
  Serial.println();

  if (WiFi.status() == WL_CONNECTED) {
    Serial.print("WiFi terhubung! IP ESP32: ");
    Serial.println(WiFi.localIP());
  } else {
    Serial.println("WiFi belum terhubung, akan coba lagi...");
  }
}

void setup() {
  for (uint8_t pin : RELAY_PINS) pinMode(pin, OUTPUT);
  setBlowerRelay(false); // Pastikan blower mati saat awal menyala

  Serial.begin(115200);
  delay(1000);

  Serial.println("GREENHOUSE ESP32 - SHT30 & 4 BLOWER");
  Wire.begin(SDA_PIN, SCL_PIN);
  Wire.setClock(50000);

  connectWiFi();
}

void loop() {
  connectWiFi();

  Serial.println("Membaca sensor...");
  float t = NAN, h = NAN;
  bool sensorOk = readSensor(t, h);

  String jsonBody;
  if (!sensorOk) {
    Serial.println("SENSOR GAGAL DIBACA");
    jsonBody = "{\"sensorOk\":false,\"t\":null,\"h\":null}";
  } else {
    Serial.print("Suhu: ");
    Serial.print(t);
    Serial.println(" C");

    Serial.print("Kelembapan: ");
    Serial.print(h);
    Serial.println(" %");

    jsonBody = "{\"t\":" + String(t, 1) + ",\"h\":" + String(h, 1) + "}";
  }

  bool serverOk = false;

  if (WiFi.status() == WL_CONNECTED) {
    HTTPClient http;
    WiFiClient plainClient;
    WiFiClientSecure secureClient;
    if (String(serverUrl).startsWith("https")) {
      // Sambungan terenkripsi, tetapi sertifikat server tidak diperiksa (lihat secrets.example.h)
      secureClient.setInsecure();
      http.begin(secureClient, serverUrl);
    } else {
      http.begin(plainClient, serverUrl);
    }
    http.setTimeout(8000);
    http.addHeader("Content-Type", "application/json");
    http.addHeader("x-device-key", deviceKey);

    int httpCode = http.POST(jsonBody);
    if (httpCode > 0) {
      String response = http.getString();
      Serial.print("Respons server (");
      Serial.print(httpCode);
      Serial.print("): ");
      Serial.println(response);

      if (httpCode == 200) {
        serverOk = true;
        // Cek perintah blower dari server ("fan":true atau "fan":false)
        blower.serverOk(
          response.indexOf("\"fan\":true") != -1,
          readNumber(response, "\"upperThreshold\":"),
          readNumber(response, "\"lowerThreshold\":"));
      }
    } else {
      Serial.print("Gagal kirim ke server: ");
      Serial.println(http.errorToString(httpCode));
    }
    http.end();
  }

  if (!serverOk) {
    blower.serverFailed(t);
    if (blower.failures >= FALLBACK_AFTER_FAILURES) {
      Serial.println("Server tidak tersambung: blower dikontrol ESP32 sendiri");
    }
  }
  setBlowerRelay(blower.fanOn);
  Serial.println(blower.fanOn ? "Blower: NYALA" : "Blower: MATI");

  delay(SEND_INTERVAL_MS);
}