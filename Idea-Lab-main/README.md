# SensorGuard — IoT Sensor Spoofing Attack Detection System

IDEA Lab Experiential Learning Project · AY 2025-26
Real-time cross-sensor correlation anomaly detection + HMAC-SHA256 replay protection

---

## Quick Start (under 5 minutes)

Prerequisites: Node.js 18+, MongoDB optional (app runs memory-only without it)

### Step 1 — Install all dependencies
  npm run install:all

### Step 2 — Configure environment
  cp server/.env.example server/.env
  (defaults work out of the box — no edits needed for demo)

### Step 3 — Start server + client together
  npm run dev

### Step 4 — Open browser
  http://localhost:5173

### Step 5 — Login
  Email:    admin@sensorguard.io
  Password: Guard@2025

---

## Tech Stack

Frontend:
  React 18 + Vite          UI framework + build tool
  Three.js + r3f           3D particle network (login) + Threat Globe
  Framer Motion            Page transitions + card animations
  Recharts                 Sensor sparklines + historical charts
  D3.js                    Cross-correlation heatmap
  Zustand                  Global state management
  Socket.io-client         Real-time data streaming
  Tailwind CSS             Custom industrial cyberpunk design system

Backend:
  Express.js               REST API
  Socket.io                Real-time bidirectional events
  Mongoose + MongoDB       Data persistence (optional)
  jsonwebtoken             JWT authentication
  bcryptjs                 Password hashing
  crypto (built-in)        HMAC-SHA256 packet signing

---

## Core Algorithm

Cross-Sensor Correlation:
  1. Maintain 60-reading sliding window per sensor
  2. Compute z-score: |value - mean| / std_dev
  3. If z > 2.5 (anomaly threshold):
     - Check all neighboring sensors z-scores
     - ALL neighbors flat (z < 0.5) → SPOOFING DETECTED
     - Neighbors also anomalous (avg z > 1.0) → LEGITIMATE EVENT
  4. Anomaly score = min(100, (maxZ / 5) * 100)

HMAC-SHA256 Replay Detection:
  1. Every packet signed: HMAC-SHA256(payload + timestamp + nonce)
  2. Verify signature with timing-safe comparison
  3. Check signature against 5-minute seen-signatures window
  4. Duplicate found → REPLAY_ATTACK alert

---

## Demo Instructions (Evaluation)

Use the red "Attack Demo" button (bottom-right of Dashboard):

  TEMPERATURE_SPOOF  — Temperature spikes 8-18 degrees, neighbors stay flat → SPOOF flagged
  HUMIDITY_SPOOF     — Humidity jumps anomalously, cross-correlation detects it
  LIGHT_SPOOF        — LDR value tampered as if sensor physically blocked
  REPLAY_ATTACK      — Duplicate HMAC signature detected on MQTT channel

What evaluators will see:
  1. Affected sensor card pulses red with SPOOF badge
  2. Anomaly Gauge jumps into red zone
  3. Attack Log receives entry with z-score + confidence %
  4. Correlation Matrix shows affected sensor diverging from others
  5. Threat Globe adds attack marker

---

## Hardware Integration (When ESP32 Arrives)

Wire sensors to ESP32:
  DHT22   → GPIO4  (temperature + humidity)
  LDR     → ADC1   (light intensity)
  KY-038  → GPIO34 (sound level)

Then in server/src/services/simulatorService.js:
  Uncomment the setupMQTT() block (around line 55)

In server/src/socket/socketHandler.js:
  Comment out: simulatorService.start()

No frontend changes needed — the Socket.io pipeline is identical.

---

## Project Structure

  sensorguard/
  ├── server/src/
  │   ├── app.js                     Entry point
  │   ├── services/
  │   │   ├── simulatorService.js    Ornstein-Uhlenbeck synthetic data + MQTT stub
  │   │   ├── anomalyDetector.js     Cross-correlation algorithm
  │   │   └── hmacService.js         HMAC-SHA256 signing + replay detection
  │   ├── socket/socketHandler.js    Real-time bridge
  │   └── routes/                    REST API
  └── client/src/
      ├── pages/
      │   ├── Login.jsx              Three.js particle auth screen
      │   ├── Dashboard.jsx          Main SIEM dashboard
      │   ├── Analytics.jsx          Historical charts (D3 + Recharts)
      │   ├── Alerts.jsx             Alert management + acknowledge
      │   ├── Sensors.jsx            Sensor status + hardware specs
      │   └── Settings.jsx           Thresholds + hardware guide
      ├── components/dashboard/
      │   ├── AnomalyGauge.jsx       SVG arc gauge
      │   ├── SensorCard.jsx         Live sparkline cards
      │   ├── AttackLog.jsx          Terminal-style event log
      │   ├── ThreatGlobe.jsx        Three.js 3D rotating globe
      │   ├── CorrelationHeatmap.jsx D3 Pearson correlation matrix
      │   └── DemoPanel.jsx          Floating attack trigger (demo)
      └── store/useStore.js          Zustand global state

---

Default credentials can be changed in server/.env.

Built for IDEA Lab Experiential Learning evaluation. Hardware integration ready.
