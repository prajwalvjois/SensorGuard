const express = require('express');
const { protect } = require('../middleware/auth');
const { getAlerts, acknowledgeAlert, getAlertStats } = require('../controllers/alertController');

const alertRouter = express.Router();
alertRouter.use(protect);
alertRouter.get('/', getAlerts);
alertRouter.get('/stats', getAlertStats);
alertRouter.patch('/:id/acknowledge', acknowledgeAlert);

module.exports = alertRouter;
