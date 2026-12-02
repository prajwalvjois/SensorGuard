const mongoose = require('mongoose');

const telemetrySchema = new mongoose.Schema({
  timestamp: { type: Number, required: true, index: true },
  receivedAt: { type: Date, required: true },
  nonce: { type: Number, required: true },
  sensors: { type: mongoose.Schema.Types.Mixed, required: true },
  analysis: { type: mongoose.Schema.Types.Mixed, required: true },
});

module.exports = mongoose.model('Telemetry', telemetrySchema);
