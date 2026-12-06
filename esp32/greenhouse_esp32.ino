
#include <DHT.h>

#define DHTPIN 15
#define DHTTYPE DHT11

DHT dht(DHTPIN, DHTTYPE);

void setup() {
  Serial.begin(115200);
  delay(1000);

  Serial.println("TEST DHT11 ESP32");

  dht.begin();
  delay(2000);
}

void loop() {
  Serial.println("Membaca sensor...");

  float h = dht.readHumidity();
  float t = dht.readTemperature();

  if (isnan(h) || isnan(t)) {
    Serial.println("SENSOR GAGAL DIBACA");
  } else {
    Serial.print("Suhu: ");
    Serial.print(t);
    Serial.println(" C");

    Serial.print("Kelembapan: ");
    Serial.print(h);
    Serial.println(" %");
  }

  delay(2500);
}
