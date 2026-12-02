#include <ArduinoJson.h>
#include <Adafruit_GFX.h>
#include <Adafruit_SSD1306.h>
#include <DHT.h>
#include <PubSubClient.h>
#include <WiFi.h>
#include <Wire.h>
#include <esp_random.h>
#include <mbedtls/md.h>
#include <sys/time.h>
#include "config.h"

constexpr int DHT_PIN = 15;
constexpr int LIGHT_PIN = 34;  // ADC1, usable with Wi-Fi
constexpr int SOUND_PIN = 35;  // ADC1, usable with Wi-Fi
constexpr int BUZZER_PIN = 18;
constexpr int ADC_MAX = 4095;
constexpr unsigned long SAMPLE_INTERVAL_MS = 2000;
constexpr unsigned long RECONNECT_INTERVAL_MS = 5000;
constexpr unsigned long BUZZER_DURATION_MS = 1000;

WiFiClient wifiClient;
PubSubClient mqtt(wifiClient);
DHT dht(DHT_PIN, DHT22);
Adafruit_SSD1306 display(128, 64, &Wire, -1);

bool displayReady = false;
bool buzzerOn = false;
unsigned long buzzerStarted = 0;
unsigned long lastSample = 0;
unsigned long lastMqttAttempt = 0;
int minimumSound = ADC_MAX;
int maximumSound = 0;

void onActuatorMessage(char* topic, byte* payload, unsigned int length) {
  constexpr char command[] = "TRIGGER_BUZZER";
  if (strcmp(topic, MQTT_ACTUATOR_TOPIC) != 0 ||
      length != sizeof(command) - 1 || memcmp(payload, command, length) != 0) {
    return;
  }

  digitalWrite(BUZZER_PIN, HIGH);
  buzzerStarted = millis();
  buzzerOn = true;
}

void updateMqtt(unsigned long now) {
  if (WiFi.status() != WL_CONNECTED) return;
  if (mqtt.connected()) {
    mqtt.loop();
    return;
  }
  if (now - lastMqttAttempt < RECONNECT_INTERVAL_MS) return;
  lastMqttAttempt = now;

  String clientId = "SensorGuard-" + WiFi.macAddress();
  const bool connected = MQTT_USERNAME[0]
    ? mqtt.connect(clientId.c_str(), MQTT_USERNAME, MQTT_PASSWORD)
    : mqtt.connect(clientId.c_str());
  if (connected && mqtt.subscribe(MQTT_ACTUATOR_TOPIC)) {
    Serial.println("MQTT connected");
  } else {
    Serial.printf("MQTT connect/subscribe failed (state %d)\n", mqtt.state());
    mqtt.disconnect();
  }
}

void addReading(JsonObject sensors, const char* channel, double value, const char* unit) {
  JsonObject reading = sensors[channel].to<JsonObject>();
  reading["value"] = value;
  reading["unit"] = unit;
}

void publishTelemetry(float temperature, float humidity, int light, int sound) {
  if (!mqtt.connected()) return;

  timeval clock;
  gettimeofday(&clock, nullptr);
  if (clock.tv_sec < 1735689600L) {
    Serial.println("Waiting for NTP clock");
    return;
  }

  JsonDocument document;
  JsonObject sensors = document["sensors"].to<JsonObject>();
  addReading(sensors, "temperature", temperature, "°C");
  addReading(sensors, "humidity", humidity, "%");
  addReading(sensors, "light", light, "ADC");
  addReading(sensors, "sound", sound, "ADC");
  document["timestamp"] = static_cast<uint64_t>(clock.tv_sec) * 1000 + clock.tv_usec / 1000;
  document["nonce"] = esp_random();

  char payload[512];
  if (measureJson(document) + 80 >= sizeof(payload)) return;
  const size_t length = serializeJson(document, payload, sizeof(payload));

  unsigned char digest[32];
  const int result = mbedtls_md_hmac(
    mbedtls_md_info_from_type(MBEDTLS_MD_SHA256),
    reinterpret_cast<const unsigned char*>(HMAC_SECRET), strlen(HMAC_SECRET),
    reinterpret_cast<const unsigned char*>(payload), length, digest
  );
  if (result != 0) {
    Serial.printf("HMAC failed (%d)\n", result);
    return;
  }

  char signature[65];
  for (size_t i = 0; i < sizeof(digest); ++i) {
    snprintf(signature + i * 2, 3, "%02x", static_cast<unsigned int>(digest[i]));
  }
  snprintf(payload + length - 1, sizeof(payload) - length + 1, ",\"signature\":\"%s\"}", signature);
  if (mqtt.publish(MQTT_TELEMETRY_TOPIC, payload)) {
    Serial.printf("Telemetry published: %.1f C, %.1f %% RH, light %d ADC, sound %d ADC\n",
                  temperature, humidity, light, sound);
  } else {
    Serial.println("MQTT publish failed");
  }
}

void updateDisplay(float temperature, float humidity, int light, int sound) {
  if (!displayReady) return;
  display.clearDisplay();
  display.setCursor(0, 0);
  const bool recentAlert = buzzerStarted && millis() - buzzerStarted < 2 * SAMPLE_INTERVAL_MS;
  display.println(recentAlert ? "ANOMALY ALERT" : mqtt.connected() ? "MQTT CONNECTED" : "MQTT OFFLINE");
  display.setCursor(0, 16);
  display.print("T:"); display.print(temperature, 1);
  display.setCursor(64, 16);
  display.print("H:"); display.print(humidity, 0);
  display.setCursor(0, 32);
  display.print("L:"); display.print(light);
  display.setCursor(0, 48);
  display.print("S:"); display.print(sound);
  display.display();
}

void setup() {
  Serial.begin(115200);
  dht.begin();
  pinMode(BUZZER_PIN, OUTPUT);
  digitalWrite(BUZZER_PIN, LOW);
  analogReadResolution(12);
  analogSetPinAttenuation(LIGHT_PIN, ADC_11db);
  analogSetPinAttenuation(SOUND_PIN, ADC_11db);

  Wire.begin(21, 22);
  displayReady = display.begin(SSD1306_SWITCHCAPVCC, 0x3C);
  if (displayReady) {
    display.setTextSize(1);
    display.setTextColor(SSD1306_WHITE);
  }

  if (!WIFI_SSID[0] || !MQTT_HOST[0] || !HMAC_SECRET[0]) {
    Serial.println("Configure Wi-Fi, MQTT and HMAC in config.h");
    return;
  }

  WiFi.mode(WIFI_STA);
  WiFi.setAutoReconnect(true);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  configTime(0, 0, "pool.ntp.org", "time.nist.gov");
  mqtt.setServer(MQTT_HOST, MQTT_PORT);
  mqtt.setCallback(onActuatorMessage);
  mqtt.setBufferSize(512);
  mqtt.setSocketTimeout(2);
  lastMqttAttempt = millis() - RECONNECT_INTERVAL_MS;
}

void loop() {
  const unsigned long now = millis();
  if (buzzerOn && now - buzzerStarted >= BUZZER_DURATION_MS) {
    digitalWrite(BUZZER_PIN, LOW);
    buzzerOn = false;
  }
  updateMqtt(now);

  const int sample = analogRead(SOUND_PIN);
  minimumSound = min(minimumSound, sample);
  maximumSound = max(maximumSound, sample);

  if (now - lastSample < SAMPLE_INTERVAL_MS) return;
  lastSample = now;

  const int sound = maximumSound - minimumSound;
  minimumSound = ADC_MAX;
  maximumSound = 0;
  const int light = ADC_MAX - analogRead(LIGHT_PIN);
  const float temperature = dht.readTemperature();
  const float humidity = dht.readHumidity();

  if (!isfinite(temperature) || !isfinite(humidity)) {
    Serial.println("DHT22 read failed");
    updateDisplay(temperature, humidity, light, sound);
    return;
  }

  publishTelemetry(temperature, humidity, light, sound);
  updateDisplay(temperature, humidity, light, sound);
}
