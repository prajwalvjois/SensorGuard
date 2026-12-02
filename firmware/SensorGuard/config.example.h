#pragma once

constexpr char WIFI_SSID[] = "";
constexpr char WIFI_PASSWORD[] = "";
constexpr char MQTT_HOST[] = "";  // LAN address of the Mosquitto host
constexpr int MQTT_PORT = 1883;
constexpr char MQTT_USERNAME[] = "";
constexpr char MQTT_PASSWORD[] = "";
constexpr char MQTT_TELEMETRY_TOPIC[] = "sensors/telemetry";
constexpr char MQTT_ACTUATOR_TOPIC[] = "sensors/actuators";
constexpr char HMAC_SECRET[] = "";  // Match server/.env
