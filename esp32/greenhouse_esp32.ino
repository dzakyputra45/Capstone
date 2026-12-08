#include <WiFi.h>
#include <HTTPClient.h>
#include <DHT.h>

#define DHTPIN 15
#define DHTTYPE DHT11

// Pin relay untuk 4 unit blower (sesuaikan dengan pin yang terpasang di ESP32 Anda)
#define RELAY_PIN 26
// Banyak modul relay aktif saat LOW; ubah ke false jika relay Anda aktif saat HIGH
#define RELAY_ACTIVE_LOW true

// ── GANTI BAGIAN INI SESUAI WIFI & IP LAPTOP ────────────────
const char* ssid = "Bang";
const char* password = "sinihpnya";
const char* serverUrl = "http://192.168.131.79:3001/api/telemetry";
// ────────────────────────────────────────────────────────────

DHT dht(DHTPIN, DHTTYPE);

void setBlowerRelay(bool fanOn) {
  if (RELAY_ACTIVE_LOW) {
    digitalWrite(RELAY_PIN, fanOn ? LOW : HIGH);
  } else {
    digitalWrite(RELAY_PIN, fanOn ? HIGH : LOW);
  }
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

  if (WiFi.status() == WL_CONNECTED) {
    HTTPClient http;
    http.begin(serverUrl);
    http.addHeader("Content-Type", "application/json");

    int httpCode = http.POST(jsonBody);
    if (httpCode > 0) {
      String response = http.getString();
      Serial.print("Respons server (");
      Serial.print(httpCode);
      Serial.print("): ");
      Serial.println(response);

      // Cek perintah blower dari server ("fan":true atau "fan":false)
      bool fanOn = (response.indexOf("\"fan\":true") != -1);
      setBlowerRelay(fanOn);
    } else {
      Serial.print("Gagal kirim ke server: ");
      Serial.println(http.errorToString(httpCode));
    }
    http.end();
  }

  delay(2500);
}