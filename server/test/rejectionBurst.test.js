const test = require('node:test');
const assert = require('node:assert/strict');
const createRejectionMonitor = require('../src/services/rejectionBurst');

test('mixed validation failures trigger once at ten and report the duplicate count', () => {
  const monitor = createRejectionMonitor();
  for (let i = 0; i < 9; i++) {
    assert.equal(monitor.record(i < 3 ? 'REPLAY_DETECTED' : 'INVALID_SIGNATURE', 100), null);
  }
  const warning = monitor.record('MALFORMED_PACKET', 100);
  assert.deepEqual(warning, { detectedAt: 100, windowMs: 10000, total: 10, duplicates: 3 });
  assert.deepEqual(monitor.currentWarning(101), warning);
  assert.equal(monitor.record('REPLAY_DETECTED', 101), null);
  assert.equal(monitor.currentWarning(30100), null);
});

test('expires old rejections and warns again for a new duplicate-only burst', () => {
  const monitor = createRejectionMonitor();
  for (let i = 0; i < 9; i++) monitor.record('REPLAY_DETECTED', 0);
  assert.equal(monitor.record('REPLAY_DETECTED', 10000), null);
  for (let i = 0; i < 8; i++) assert.equal(monitor.record('REPLAY_DETECTED', 10001), null);
  assert.equal(monitor.record('REPLAY_DETECTED', 10001).duplicates, 10);
  for (let i = 0; i < 9; i++) assert.equal(monitor.record('INVALID_SIGNATURE', 40001), null);
  assert.equal(monitor.record('INVALID_SIGNATURE', 40001).duplicates, 0);
});
