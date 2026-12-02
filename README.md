# SensorGuard

SensorGuard accepts telemetry from an ESP32 fitted with a DHT22, LDR and KY-038. The ESP32 signs each packet and publishes it to Mosquitto. The Node.js backend checks the HMAC, capture timestamp and nonce before using the readings for anomaly detection, MongoDB history or the React dashboard. A physical anomaly can also trigger the ESP32 buzzer over MQTT.

## Wire the ESP32 DevKit V1

| Component | Signal | Reading or action |
| --- | --- | --- |
| DHT22 | GPIO 15 | Temperature in °C and relative humidity in % |
| LDR module analog output | GPIO 34 (ADC1) | 12-bit light reading, inverted so higher counts indicate brighter light |
| KY-038 analog output | GPIO 35 (ADC1) | Peak-to-peak 12-bit ADC counts over each two-second interval |
| SSD1306 OLED | GPIO 21 (SDA), GPIO 22 (SCL) | Local readings, MQTT connection and alert status |
| Active buzzer module | GPIO 18 | Active-high pulse on a backend anomaly alert |

Use common ground and keep ESP32 signal voltages within 3.3 V. The report's wiring table lists GPIO 14 for the KY-038. GPIO 35 matches the firmware on main and keeps the analog input on ADC1, which works with Wi-Fi enabled. The light and sound channels require calibration against reference instruments before they can be reported in lux or dB.

## Configure and run

1. Install Node.js 18 or later, Mosquitto 2 and MongoDB. Start MongoDB and configure Mosquitto to listen on an address reachable by the ESP32 on your LAN. You can use MQTT username/password authentication by matching the broker settings on the server and firmware.
2. From the repo root, run `npm run install:all`. Copy `server/.env.example` to `server/.env`. Set `HMAC_SECRET` to a private random value, `JWT_SECRET` to a separate private random value, and `MQTT_BROKER_URL` and `MONGODB_URI` to the running services. Set `DEFAULT_ADMIN_EMAIL` and `DEFAULT_ADMIN_PASSWORD` for the first startup if you are using a new database and want custom sign-in credentials.
3. Open `firmware/SensorGuard/SensorGuard.ino` in Arduino IDE and select the ESP32 development board. Install the Espressif ESP32 3.x board package and the ArduinoJson 7, DHT sensor library, Adafruit Unified Sensor, Adafruit SSD1306, Adafruit GFX and PubSubClient libraries. Copy `config.example.h` to `config.h` in the sketch folder. Set the board's Wi-Fi credentials, broker LAN address, MQTT credentials if required, and the same HMAC secret as the backend. Match any customized MQTT topics in both files.
4. Flash the sketch and open the serial monitor at 115200 baud. The ESP32 needs access to an NTP server to send epoch timestamps. On startup, look for `MQTT connected` and `Telemetry published`.
5. Run `npm run dev` from the repo root and open [SensorGuard](http://localhost:5173). The default local sign-in uses `admin@sensorguard.io` and `Guard@2025` unless you configured a different admin. For a deployed frontend, serve `/api` and `/socket.io` through the frontend origin or set `VITE_API_URL` and `VITE_SOCKET_URL` and match `CLIENT_URL` on the backend.

## Verify the device

- Confirm `/api/health` shows MQTT as `subscribed` and MongoDB as `connected`. With the ESP32 off and a fresh server, the dashboard should say **Waiting for ESP32 telemetry**.
- Power up the ESP32. Confirm the page reports **Live ESP32 telemetry** and the accepted packet count increases roughly every two seconds. Cover and uncover the LDR, then check that its dashboard value changes in step with the OLED. Check the DHT22 and KY-038 on the Sensors page as well.
- Power off the ESP32. After eight seconds without a packet, the page marks the last readings as stale. Historical data remains visible.
- Use `server/.env` to adjust the light and sound deadbands against measurements from the installed hardware. The default deadbands are 3 °C, 8 percentage points, 150 light counts and 3,000 sound counts. Database connectivity enables persistence. Memory mode holds history only while the server is running.
