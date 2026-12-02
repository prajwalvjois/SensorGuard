const assert = require('node:assert/strict');
const { createHmac, randomBytes } = require('node:crypto');
const test = require('node:test');

process.env.HMAC_SECRET = randomBytes(32).toString('hex');
process.env.TIMESTAMP_TOLERANCE_MS = '5000';
process.env.NONCE_CACHE_TTL_MS = '60000';

const telemetry = require('../src/services/telemetryService');
const hmac = require('../src/services/hmacService');

const sensors = {
  temperature: { value: 23.7, unit: '°C' },
  humidity: { value: 53.2, unit: '%' },
  light: { value: 321, unit: 'ADC' },
  sound: { value: 54, unit: 'ADC' },
};

function encode(timestamp, nonce, readings = sensors, secret = process.env.HMAC_SECRET) {
  const json = JSON.stringify({ sensors: readings, timestamp, nonce }).replace('"value":23.7', '"value":2.37e1');
  const signature = createHmac('sha256', secret).update(json).digest('hex');
  return Buffer.from(json.slice(0, -1) + ',"signature":"' + signature + '"}');
}

test('persisted nonces remain protected during their replay window', () => {
  const now = Date.now();
  const bytes = Buffer.from('restored nonce test');
  const signature = createHmac('sha256', process.env.HMAC_SECRET).update(bytes).digest('hex');
  hmac.restoreNonce(101, new Date(now - 1000), now);
  hmac.restoreNonce(102, new Date(now - 61000), now);
  assert.equal(hmac.verify(bytes, signature, now, 101, now), 'REPLAY_DETECTED');
  assert.equal(hmac.verify(bytes, signature, now, 102, now), 'OK');
});

test('only fresh, authenticated readings advance the sensor history', () => {
  const readingEvents = [];
  const rejected = [];
  telemetry.on('reading', packet => readingEvents.push(packet));
  telemetry.on('rejected', reason => rejected.push(reason));

  const now = Date.now();
  telemetry.accept(encode(now, 1));
  telemetry.accept(encode(now, 2, sensors, 'different-test-key'));
  telemetry.accept(encode(now - 6000, 3));
  telemetry.accept(encode(now + 6000, 4));
  telemetry.accept(encode(now, 1, { ...sensors, light: { value: 123, unit: 'ADC' } }));
  telemetry.accept(encode(now, 5, { ...sensors, light: { value: 123, unit: 'lux' } }));
  telemetry.accept(Buffer.from(JSON.stringify({ sensors, timestamp: now, nonce: 6 })));

  assert.equal(readingEvents.length, 1);
  assert.deepEqual(readingEvents[0].sensors, sensors);
  assert.equal(readingEvents[0].timestamp, now);
  assert.equal(readingEvents[0].hmac.status, 'VALID');
  assert.equal(readingEvents[0].simulationMode, false);
  assert.deepEqual(telemetry.getHistory().light, [{ value: 321, timestamp: now, isAnomaly: false, anomalyScore: 0 }]);
  assert.deepEqual(rejected, [
    'INVALID_SIGNATURE',
    'STALE_TIMESTAMP',
    'STALE_TIMESTAMP',
    'REPLAY_DETECTED',
    'INVALID_SENSOR_DATA',
    'MALFORMED_SIGNATURE',
  ]);
});
