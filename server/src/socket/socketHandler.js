const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const { randomUUID } = require('node:crypto');
const telemetry = require('../services/telemetryService');
const anomalyDetector = require('../services/anomalyDetector');
const Alert = require('../models/Alert');
const createRejectionMonitor = require('../services/rejectionBurst');

const alertTimes = new Map();
const throttleMs = 300;

async function publishAlert(io, key, data) {
  const now = Date.now();
  if (now - (alertTimes.get(key) || 0) < throttleMs) return;
  alertTimes.set(key, now);

  let alert = { ...data, _id: randomUUID(), createdAt: new Date(now) };
  if (mongoose.connection.readyState === 1) {
    try {
      alert = await Alert.create(data);
    } catch (err) {
      console.warn('[Alerts] MongoDB save failed:', err.message);
    }
  }
  telemetry.storeAlert(alert);
  io.emit('newAlert', alert);
}

module.exports = function setupSocketHandlers(io) {
  const rejections = createRejectionMonitor();
  io.use((socket, next) => {
    const token = socket.handshake.auth?.token;
    if (!token) return next(new Error('UNAUTHORIZED'));
    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET || 'fallback-dev-secret');
      socket.userRole = decoded.role;
      next();
    } catch {
      next(new Error('INVALID_TOKEN'));
    }
  });

  io.on('connection', socket => {
    socket.emit('telemetrySnapshot', {
      history: telemetry.getHistory(),
      latestReading: telemetry.latestReading,
      tickCount: telemetry.tickCount,
      thresholds: anomalyDetector.thresholds,
      serverTime: Date.now(),
    });
    socket.emit('initialAlerts', telemetry.getInMemoryAlerts());
    const warning = rejections.currentWarning();
    if (warning) socket.emit('rejectionBurst', warning);

    socket.on('updateThreshold', request => {
      if (socket.userRole !== 'admin' || !request) return;
      const { key, value } = request;
      if (anomalyDetector.updateThreshold(key, value)) io.emit('thresholdUpdated', { key, value });
    });
  });

  telemetry.on('reading', packet => {
    io.emit('sensorReading', packet);

    const { analysis } = packet;
    if (!analysis.hasAnomaly) return;
    const { sensor, zScore, neighborZScore, confidence, verdict, isSpoofing } = analysis.primaryAttack;
    const { anomalyScore } = analysis;
    const severity = anomalyScore >= 80 ? 'critical' :
      anomalyScore >= 60 ? 'high' : anomalyScore >= 40 ? 'medium' : 'low';

    void publishAlert(io, sensor, {
      type: isSpoofing ? 'SENSOR_SPOOF' : 'THRESHOLD_BREACH',
      severity,
      sensor,
      title: 'Sensor anomaly — ' + sensor,
      description: 'Z-score ' + zScore.toFixed(2) + ' with ' + verdict.toLowerCase().replaceAll('_', ' ') + ' across channels.',
      anomalyScore,
      details: {
        zScores: analysis.zScores,
        correlationMatrix: analysis.correlationMatrix,
        hmacStatus: packet.hmac.status,
        windowSize: analysis.windowSize,
      },
      attackVector: {
        sensorAffected: sensor,
        deviationZScore: zScore,
        neighborZScore,
        hmacStatus: packet.hmac.status,
        confidence,
      },
    });
  });

  telemetry.on('rejected', reason => {
    const warning = rejections.record(reason);
    if (warning) io.emit('rejectionBurst', warning);
    const replayed = reason === 'REPLAY_DETECTED';
    const hmacStatus = replayed ? 'REPLAYED' : 'REJECTED';
    void publishAlert(io, reason, {
      type: replayed ? 'REPLAY_ATTACK' : 'DATA_INJECTION',
      severity: replayed ? 'critical' : 'high',
      sensor: 'MQTT Channel',
      title: replayed ? 'Replay detected' : 'Telemetry rejected',
      description: reason.replaceAll('_', ' '),
      details: { reason, hmacStatus },
      attackVector: { hmacStatus },
    });
  });
};
