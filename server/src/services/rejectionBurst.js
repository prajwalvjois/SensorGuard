const threshold = 10;
const windowMs = 10_000;
const cooldownMs = 30_000;

module.exports = function createRejectionMonitor() {
  const recent = [];
  let lastWarning = null;

  function currentWarning(now = Date.now()) {
    return lastWarning && now - lastWarning.detectedAt < cooldownMs ? lastWarning : null;
  }

  function record(reason, now = Date.now()) {
    while (recent.length && recent[0].time <= now - windowMs) recent.shift();
    if (recent.length === threshold) recent.shift();
    recent.push({ time: now, duplicate: reason === 'REPLAY_DETECTED' });
    if (recent.length < threshold || currentWarning(now)) return null;

    const duplicates = recent.filter(event => event.duplicate).length;
    lastWarning = { detectedAt: now, windowMs, total: threshold, duplicates };
    return lastWarning;
  }

  return { record, currentWarning };
};
