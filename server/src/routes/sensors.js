const express = require('express');
const { protect } = require('../middleware/auth');
const telemetry = require('../services/telemetryService');

const router = express.Router();
router.use(protect);

router.get('/history', (req, res) => {
  res.json({ success: true, data: telemetry.getHistory() });
});

router.get('/status', (req, res) => {
  res.json({ success: true, data: telemetry.getStatus() });
});

module.exports = router;
