// Client-side analysis of the telemetry the dashboard already receives.
// Nothing here feeds back to the backend detector or the ESP32 buzzer.
import { SENSORS, SENSOR_KEYS, BASELINE_WINDOW, SAMPLE_INTERVAL_MS } from './sensors';

// ─── Basic statistics ────────────────────────────────────────────────────────
export function mean(values) {
  if (!values.length) return null;
  let sum = 0;
  for (const v of values) sum += v;
  return sum / values.length;
}

export function stdDev(values) {
  if (values.length < 2) return 0;
  const m = mean(values);
  let acc = 0;
  for (const v of values) acc += (v - m) ** 2;
  return Math.sqrt(acc / values.length);
}

function linearSlope(xs, ys) {
  const n = xs.length;
  if (n < 3) return 0;
  const mx = mean(xs);
  const my = mean(ys);
  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i++) {
    num += (xs[i] - mx) * (ys[i] - my);
    den += (xs[i] - mx) ** 2;
  }
  return den ? num / den : 0;
}

export function pearson(a, b) {
  const n = Math.min(a.length, b.length);
  if (n < 5) return null;
  const x = a.slice(-n);
  const y = b.slice(-n);
  const mx = mean(x);
  const my = mean(y);
  let num = 0;
  let dx = 0;
  let dy = 0;
  for (let i = 0; i < n; i++) {
    num += (x[i] - mx) * (y[i] - my);
    dx += (x[i] - mx) ** 2;
    dy += (y[i] - my) ** 2;
  }
  if (!dx || !dy) return null; // a flat signal has no defined correlation
  return num / Math.sqrt(dx * dy);
}

// ─── Baseline and quiet zone ────────────────────────────────────────────────
// Mirrors the backend detector: the baseline is the mean of the previous
// (window − 1) readings, and deviations smaller than the deadband never alert.
export function withBaseline(points, sensor, window = BASELINE_WINDOW) {
  const deadband = SENSORS[sensor].deadband;
  const out = [];
  let runningSum = 0;
  const queue = [];
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    const baseline = queue.length >= 2 ? runningSum / queue.length : null;
    out.push({
      t: p.timestamp,
      value: p.value,
      baseline,
      zone: baseline == null ? null : [baseline - deadband, baseline + deadband],
      anomaly: p.isAnomaly ? p.value : null,
    });
    queue.push(p.value);
    runningSum += p.value;
    if (queue.length > window - 1) runningSum -= queue.shift();
  }
  return out;
}

// ─── Per-sensor summary ─────────────────────────────────────────────────────
export function trendOf(sensor, slopePerMin) {
  const deadband = SENSORS[sensor].deadband;
  const fiveMinChange = slopePerMin * 5;
  if (Math.abs(fiveMinChange) < deadband * 0.15) return { dir: 'steady', label: 'Steady' };
  return slopePerMin > 0 ? { dir: 'up', label: 'Rising' } : { dir: 'down', label: 'Falling' };
}

export function sensorSummary(points, sensor) {
  if (!points?.length) return null;
  const values = points.map(p => p.value);
  const current = values[values.length - 1];
  const prev = values.slice(-BASELINE_WINDOW, -1);
  const baseline = prev.length ? mean(prev) : current;
  const deviation = current - baseline;
  const deadband = SENSORS[sensor].deadband;

  // Trend over the last minute, ignoring readings the detector flagged so a
  // single spike does not read as a rising or falling environment.
  const lastMinute = points.slice(-30);
  const calm = lastMinute.filter(p => !p.isAnomaly);
  const recent = calm.length >= 3 ? calm : lastMinute;
  const t0 = recent[0].timestamp;
  const slopePerMin = linearSlope(
    recent.map(p => (p.timestamp - t0) / 60000),
    recent.map(p => p.value),
  );

  const windowValues = values.slice(-BASELINE_WINDOW);
  const spiking = points[points.length - 1].isAnomaly;
  return {
    current,
    baseline,
    deviation,
    // 0 = sitting on the baseline, 1 = at the edge of the quiet zone (alerts possible beyond it)
    headroomUsed: Math.abs(deviation) / deadband,
    noise: stdDev(values.slice(-30)),
    min: Math.min(...windowValues),
    max: Math.max(...windowValues),
    slopePerMin,
    trend: spiking ? { dir: deviation >= 0 ? 'up' : 'down', label: 'Spike' } : trendOf(sensor, slopePerMin),
    anomalies: points.filter(p => p.isAnomaly).length,
    samples: points.length,
  };
}

// ─── Packet stream health ────────────────────────────────────────────────────
export function streamHealth(points) {
  if (!points || points.length < 2) return null;
  const intervals = [];
  for (let i = 1; i < points.length; i++) {
    intervals.push({ t: points[i].timestamp, seconds: (points[i].timestamp - points[i - 1].timestamp) / 1000 });
  }
  const secs = intervals.map(i => i.seconds).filter(s => s > 0);
  const sorted = [...secs].sort((a, b) => a - b);
  const spanMs = points[points.length - 1].timestamp - points[0].timestamp;
  const expected = Math.floor(spanMs / SAMPLE_INTERVAL_MS) + 1;
  const gaps = secs.filter(s => s > (SAMPLE_INTERVAL_MS / 1000) * 2.5);
  return {
    intervals,
    received: points.length,
    expected,
    delivery: Math.min(1, points.length / expected),
    medianInterval: sorted[Math.floor(sorted.length / 2)] ?? null,
    jitter: stdDev(secs),
    longestGap: sorted[sorted.length - 1] ?? null,
    gapCount: gaps.length,
    spanMinutes: spanMs / 60000,
  };
}

// ─── Cross-sensor correlation ───────────────────────────────────────────────
export function correlation(history, count) {
  const series = Object.fromEntries(
    SENSOR_KEYS.map(k => [k, (history[k] || []).slice(-count).map(p => p.value)]),
  );
  const matrix = {};
  const pairs = [];
  for (const a of SENSOR_KEYS) {
    matrix[a] = {};
    for (const b of SENSOR_KEYS) {
      matrix[a][b] = a === b ? 1 : pearson(series[a], series[b]);
    }
  }
  for (let i = 0; i < SENSOR_KEYS.length; i++) {
    for (let j = i + 1; j < SENSOR_KEYS.length; j++) {
      const a = SENSOR_KEYS[i];
      const b = SENSOR_KEYS[j];
      pairs.push({ a, b, r: matrix[a][b] });
    }
  }
  pairs.sort((x, y) => Math.abs(y.r ?? 0) - Math.abs(x.r ?? 0));
  return { matrix, pairs, samples: series.temperature.length };
}

export function describeCorrelation(r) {
  if (r == null) return { strength: 'No data', sentence: 'One of the signals is flat, so there is nothing to compare.' };
  const abs = Math.abs(r);
  const strength = abs >= 0.7 ? 'Strong' : abs >= 0.4 ? 'Moderate' : abs >= 0.2 ? 'Weak' : 'None';
  if (strength === 'None') return { strength, sentence: 'These move independently of each other.' };
  const together = r > 0 ? 'rise and fall together' : 'move in opposite directions';
  return { strength, sentence: `${strength} link — they tend to ${together}.` };
}

// ─── Derived environment ────────────────────────────────────────────────────
// Magnus formula, valid for roughly −45 to 60 °C.
export function dewPoint(tempC, rh) {
  if (!Number.isFinite(tempC) || !Number.isFinite(rh) || rh <= 0) return null;
  const b = 17.62;
  const c = 243.12;
  const gamma = Math.log(rh / 100) + (b * tempC) / (c + tempC);
  return (c * gamma) / (b - gamma);
}

// ─── Events ──────────────────────────────────────────────────────────────────
export const EVENT_CATEGORIES = {
  isolated: {
    key: 'isolated',
    label: 'Isolated deviation',
    short: 'Isolated',
    tone: 'serious',
    explain: 'One sensor jumped while the others stayed flat. Typical of tampering with a single sensor or a spoofed value.',
  },
  correlated: {
    key: 'correlated',
    label: 'Multi-sensor event',
    short: 'Multi-sensor',
    tone: 'warn',
    explain: 'A sensor crossed its threshold while other sensors moved too. Typical of a real physical change in the room.',
  },
  replay: {
    key: 'replay',
    label: 'Replay blocked',
    short: 'Replay',
    tone: 'critical',
    explain: 'A correctly signed packet arrived a second time. The backend dropped it because its nonce was already used.',
  },
  rejected: {
    key: 'rejected',
    label: 'Packet rejected',
    short: 'Rejected',
    tone: 'critical',
    explain: 'A packet failed validation — bad signature, stale timestamp or invalid data — and never reached the readings.',
  },
  system: {
    key: 'system',
    label: 'System',
    short: 'System',
    tone: 'info',
    explain: 'System notice.',
  },
};

export const EVENT_ORDER = ['isolated', 'correlated', 'replay', 'rejected'];

export function eventCategory(alert) {
  switch (alert?.type) {
    case 'SENSOR_SPOOF': return 'isolated';
    case 'THRESHOLD_BREACH': return 'correlated';
    case 'REPLAY_ATTACK': return 'replay';
    case 'DATA_INJECTION': return 'rejected';
    default: return 'system';
  }
}

const REASONS = {
  INVALID_SIGNATURE: 'Signature mismatch — packet forged or altered in transit',
  MALFORMED_SIGNATURE: 'Missing or malformed signature',
  STALE_TIMESTAMP: 'Timestamp outside the freshness window',
  REPLAY_DETECTED: 'Nonce already used — replayed packet',
  INVALID_NONCE: 'Nonce missing or out of range',
  INVALID_SENSOR_DATA: 'Sensor values missing, mislabelled or out of range',
  MALFORMED_PACKET: 'Packet too large or not valid JSON',
  HMAC_NOT_CONFIGURED: 'Backend has no HMAC secret configured',
};

export function rejectionReason(alert) {
  const code = alert?.details?.reason || String(alert?.description || '').trim().replaceAll(' ', '_');
  return { code, text: REASONS[code] || alert?.description || 'Unknown reason' };
}

export function verdictOf(alert) {
  const text = String(alert?.description || '').toLowerCase();
  if (text.includes('isolated')) return 'isolated';
  if (text.includes('correlated')) return 'correlated';
  if (text.includes('mixed')) return 'mixed';
  return null;
}

export function alertTime(alert) {
  return alert?.createdAt ? new Date(alert.createdAt).getTime() : null;
}

// Same banding the backend uses for alert severity.
export function threatLevel(score, hasReading) {
  if (!hasReading) return { key: 'idle', label: 'No data', tone: 'info' };
  if (score >= 80) return { key: 'critical', label: 'Critical', tone: 'critical' };
  if (score >= 60) return { key: 'high', label: 'High', tone: 'serious' };
  if (score >= 40) return { key: 'elevated', label: 'Elevated', tone: 'warn' };
  if (score > 0) return { key: 'low', label: 'Low', tone: 'info' };
  return { key: 'normal', label: 'Normal', tone: 'good' };
}

export const SEVERITY = {
  critical: { label: 'Critical', tone: 'critical' },
  high: { label: 'High', tone: 'serious' },
  medium: { label: 'Medium', tone: 'warn' },
  low: { label: 'Low', tone: 'info' },
  info: { label: 'Info', tone: 'info' },
};
