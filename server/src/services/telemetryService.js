const { EventEmitter } = require('node:events');
const { randomUUID } = require('node:crypto');
const mongoose = require('mongoose');
const mqtt = require('mqtt');
const Alert = require('../models/Alert');
const Telemetry = require('../models/Telemetry');
const anomalyDetector = require('./anomalyDetector');
const hmacService = require('./hmacService');

const telemetryTopic = process.env.MQTT_TOPIC_TELEMETRY || 'sensors/telemetry';
const actuatorTopic = process.env.MQTT_TOPIC_ACTUATOR || 'sensors/actuators';
const signatureField = /,"signature":"([0-9a-f]{64})"}$/;
const closingBrace = Buffer.from('}');
const channels = {
  temperature: { unit: '°C', min: -40, max: 80 },
  humidity: { unit: '%', min: 0, max: 100 },
  light: { unit: 'ADC', min: 0, max: 4095 },
  sound: { unit: 'ADC', min: 0, max: 4095 },
};
const maxHistory = 300;

function validSensors(sensors) {
  return sensors && Object.keys(sensors).length === Object.keys(channels).length &&
    Object.entries(channels).every(([name, { unit, min, max }]) => {
      const reading = sensors[name];
      return reading?.unit === unit && Number.isFinite(reading.value) &&
        reading.value >= min && reading.value <= max && (unit !== 'ADC' || Number.isInteger(reading.value));
    });
}

class TelemetryService extends EventEmitter {
  constructor() {
    super();
    this.sessionId = randomUUID();
    this.history = Object.fromEntries(Object.keys(channels).map(name => [name, []]));
    this.inMemoryAlerts = [];
    this.latestReading = null;
    this.tickCount = 0;
    this.mqttStatus = process.env.HMAC_SECRET ? 'connecting' : 'unconfigured';
  }

  async restoreHistory() {
    if (mongoose.connection.readyState !== 1) return;
    const [readings, alerts] = await Promise.allSettled([
      Telemetry.find().sort({ timestamp: -1, _id: -1 }).limit(maxHistory).lean(),
      Alert.find().sort({ createdAt: -1 }).limit(200).lean(),
    ]);
    if (readings.status === 'fulfilled') {
      for (const packet of readings.value.reverse()) {
        if (validSensors(packet.sensors)) {
          this.addToHistory(packet);
          if (packet.receivedAt instanceof Date) hmacService.restoreNonce(packet.nonce, packet.receivedAt);
        }
      }
    } else {
      console.warn('[Telemetry] Could not restore history:', readings.reason.message);
    }
    if (alerts.status === 'fulfilled') this.inMemoryAlerts = alerts.value;
    else console.warn('[Alerts] Could not restore history:', alerts.reason.message);
  }

  start() {
    if (this.mqttClient) return;
    if (!process.env.HMAC_SECRET) {
      console.warn('[MQTT] Set HMAC_SECRET to enable hardware telemetry');
      return;
    }

    const port = process.env.MQTT_PORT || 1883;
    const broker = process.env.MQTT_BROKER_URL || process.env.MQTT_BROKER || ('mqtt://127.0.0.1:' + port);
    const brokerUrl = new URL(broker);
    if (process.env.MQTT_PORT && !brokerUrl.port) brokerUrl.port = port;
    this.mqttClient = mqtt.connect(brokerUrl.toString(), {
      username: process.env.MQTT_USERNAME || undefined,
      password: process.env.MQTT_PASSWORD || undefined,
      resubscribe: false,
    });
    this.mqttClient.on('connect', () => {
      this.mqttClient.subscribe(telemetryTopic, (err, granted) => {
        if (err || granted?.[0]?.qos === 128) {
          this.mqttStatus = 'subscription-error';
          console.warn('[MQTT] Telemetry subscription failed:', err?.message || telemetryTopic);
          return;
        }
        if (this.mqttClient.connected) {
          this.mqttStatus = 'subscribed';
          console.log('[MQTT] Subscribed to', telemetryTopic);
        }
      });
    });
    this.mqttClient.on('close', () => { this.mqttStatus = 'disconnected'; });
    this.mqttClient.on('error', err => console.warn('[MQTT]', err.message));
    this.mqttClient.on('message', (topic, message, packet) => {
      if (topic === telemetryTopic && !packet.retain) this.accept(message);
    });
  }

  accept(message) {
    if (message.length > 1024) return this.emit('rejected', 'MALFORMED_PACKET');

    // Firmware appends the signature after signing the exact unsigned JSON bytes.
    const raw = message.toString('utf8');
    const match = signatureField.exec(raw);
    if (!match || !raw.endsWith(match[0])) return this.emit('rejected', 'MALFORMED_SIGNATURE');
    const signedBytes = Buffer.concat([message.subarray(0, -match[0].length), closingBrace]);
    let payload;
    try {
      payload = JSON.parse(signedBytes.toString('utf8'));
    } catch {
      return this.emit('rejected', 'MALFORMED_PACKET');
    }

    const { sensors, timestamp, nonce } = payload;
    if (!validSensors(sensors)) return this.emit('rejected', 'INVALID_SENSOR_DATA');
    const result = hmacService.verify(signedBytes, match[1], timestamp, nonce);
    if (result !== 'OK') return this.emit('rejected', result);

    const analysis = anomalyDetector.analyze(sensors);
    const packet = {
      sessionId: this.sessionId,
      source: 'esp32',
      simulationMode: false,
      timestamp,
      receivedAt: Date.now(),
      sensors,
      analysis,
      hmac: { status: 'VALID', timestamp, nonce, isReplay: false },
    };
    this.latestReading = packet;
    this.tickCount++;
    this.addToHistory(packet);

    if (mongoose.connection.readyState === 1) {
      Telemetry.create({ timestamp, receivedAt: packet.receivedAt, nonce, sensors, analysis })
        .catch(err => console.warn('[Telemetry] MongoDB save failed:', err.message));
    }
    if (analysis.hasAnomaly) this.mqttClient?.publish(actuatorTopic, 'TRIGGER_BUZZER');
    this.emit('reading', packet);
  }

  addToHistory({ sensors, timestamp, analysis }) {
    for (const name of Object.keys(channels)) {
      const points = this.history[name];
      points.push({ value: sensors[name].value, timestamp, isAnomaly: analysis.isAnomaly[name], anomalyScore: analysis.anomalyScore });
      if (points.length > maxHistory) points.shift();
    }
  }

  getHistory() {
    return this.history;
  }

  getStatus() {
    return {
      source: 'esp32',
      sessionId: this.sessionId,
      isRunning: this.mqttStatus === 'subscribed',
      mqttStatus: this.mqttStatus,
      tickCount: this.tickCount,
      lastReadingAt: this.latestReading?.timestamp ?? null,
      simulationMode: false,
    };
  }

  getInMemoryAlerts(limit = 50) {
    return this.inMemoryAlerts.slice(0, limit);
  }

  storeAlert(alert) {
    this.inMemoryAlerts.unshift(alert);
    if (this.inMemoryAlerts.length > 200) this.inMemoryAlerts.pop();
  }
}

module.exports = new TelemetryService();
