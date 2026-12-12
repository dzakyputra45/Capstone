#include <WiFi.h>
#include <HTTPClient.h>
#include <DHT.h>
#include "fallback.h"
// WiFi, alamat server, dan kunci perangkat (lihat secrets.example.h)
#include "secrets.h"

#define DHTPIN 15
#define DHTTYPE DHT11

// Pin relay untuk 4 unit blower (sesuaikan dengan pin yang terpasang di ESP32 Anda)
#define RELAY_PIN 26
// Banyak modul relay aktif saat LOW; ubah ke false jika relay Anda aktif saat HIGH
#define RELAY_ACTIVE_LOW true

DHT dht(DHTPIN, DHTTYPE);
BlowerControl blower;

void setBlowerRelay(bool fanOn) {
  if (RELAY_ACTIVE_LOW) {
    digitalWrite(RELAY_PIN, fanOn ? LOW : HIGH);
  } else {
    digitalWrite(RELAY_PIN, fanOn ? HIGH : LOW);
  }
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
  Serial.begin(115200);
  delay(1000);

  pinMode(RELAY_PIN, OUTPUT);
  setBlowerRelay(false); // Pastikan blower mati saat awal menyala

  Serial.println("GREENHOUSE ESP32 - DHT11 & BLOWER");
  dht.begin();
  delay(2000);

  connectWiFi();
}

void loop() {
  connectWiFi();

  Serial.println("Membaca sensor...");
  float h = dht.readHumidity();
  float t = dht.readTemperature();

  String jsonBody;
  if (isnan(h) || isnan(t)) {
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
    http.begin(serverUrl);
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

  delay(2500);
}