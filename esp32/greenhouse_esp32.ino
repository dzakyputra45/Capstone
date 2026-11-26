
#include <DHT.h>

// ==============================
// KONFIGURASI PIN
// ==============================

#define DHTPIN 15
#define DHTTYPE DHT11

#define LAMP_PIN 2

// ==============================
// BATAS SUHU DAN KELEMBAPAN
// ==============================

#define BATAS_SUHU 30.0
#define BATAS_KELEMBAPAN 60.0

// Inisialisasi DHT11
DHT dht(DHTPIN, DHTTYPE);

// ==============================
// SETUP
// ==============================

void setup() {

  Serial.begin(115200);

  // Inisialisasi LED
  pinMode(LAMP_PIN, OUTPUT);
  digitalWrite(LAMP_PIN, LOW);

  // Inisialisasi sensor
  dht.begin();

  Serial.println();
  Serial.println("==================================");
  Serial.println(" MONITORING GREENHOUSE ANGGREK ");
  Serial.println("==================================");

  Serial.println("Sensor DHT11 menggunakan D15");
  Serial.println("LED menggunakan D2");

  delay(2000);
}

// ==============================
// LOOP
// ==============================

void loop() {

  // Membaca sensor
  float suhu = dht.readTemperature();
  float kelembapan = dht.readHumidity();

  Serial.println();
  Serial.println("========== DATA SENSOR ==========");

  // Memeriksa sensor
  if (isnan(suhu) || isnan(kelembapan)) {

    Serial.println("ERROR: DHT11 TIDAK TERBACA!");

    digitalWrite(LAMP_PIN, LOW);

    delay(2000);
    return;
  }

  // Menampilkan suhu
  Serial.print("Suhu        : ");
  Serial.print(suhu);
  Serial.println(" °C");

  // Menampilkan kelembapan
  Serial.print("Kelembapan  : ");
  Serial.print(kelembapan);
  Serial.println(" %");

  // ==============================
  // LOGIKA KONDISI GREENHOUSE
  // ==============================

  if (suhu > BATAS_SUHU ||
      kelembapan < BATAS_KELEMBAPAN) {

    Serial.println("Status      : PERINGATAN!");

    digitalWrite(LAMP_PIN, HIGH);

  } else {

    Serial.println("Status      : NORMAL");

    digitalWrite(LAMP_PIN, LOW);
  }

  // Status LED
  Serial.print("Lampu       : ");

  if (digitalRead(LAMP_PIN) == HIGH) {
    Serial.println("MENYALA");
  } else {
    Serial.println("MATI");
  }

  Serial.println("==================================");

  // Pembacaan setiap 2 detik
  delay(2000);
}
