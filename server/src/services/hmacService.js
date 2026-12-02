const { createHmac, timingSafeEqual } = require('node:crypto');

const timestampToleranceMs = Number(process.env.TIMESTAMP_TOLERANCE_MS || 5000);
const nonceTtlMs = Number(process.env.NONCE_CACHE_TTL_MS || 60000);

if (!Number.isSafeInteger(timestampToleranceMs) || timestampToleranceMs <= 0 ||
    !Number.isSafeInteger(nonceTtlMs) || nonceTtlMs < 2 * timestampToleranceMs) {
  throw new Error('Set a positive timestamp tolerance and a nonce cache TTL of at least twice that tolerance');
}

const seenNonces = new Map();

function verify(message, signature, timestamp, nonce, now = Date.now()) {
  if (!process.env.HMAC_SECRET) return 'HMAC_NOT_CONFIGURED';
  if (typeof signature !== 'string' || !/^[0-9a-f]{64}$/.test(signature)) return 'MALFORMED_SIGNATURE';

  const expected = createHmac('sha256', process.env.HMAC_SECRET).update(message).digest();
  if (!timingSafeEqual(Buffer.from(signature, 'hex'), expected)) return 'INVALID_SIGNATURE';

  if (!Number.isSafeInteger(timestamp) || Math.abs(now - timestamp) > timestampToleranceMs) {
    return 'STALE_TIMESTAMP';
  }
  if (!Number.isSafeInteger(nonce) || nonce < 0 || nonce > 0xffffffff) return 'INVALID_NONCE';

  for (const [key, expiresAt] of seenNonces) {
    if (expiresAt <= now) seenNonces.delete(key);
    else break;
  }
  if (seenNonces.has(nonce)) return 'REPLAY_DETECTED';
  seenNonces.set(nonce, now + nonceTtlMs);
  return 'OK';
}

function restoreNonce(nonce, receivedAt, now = Date.now()) {
  if (Number.isSafeInteger(nonce) && now - receivedAt.getTime() < nonceTtlMs) {
    seenNonces.set(nonce, now + nonceTtlMs);
  }
}

module.exports = { verify, restoreNonce };
