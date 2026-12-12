/// <reference path="../pb_data/types.d.ts" />

/**
 * Helpers for pb_hooks/abuse.pb.js and signup_code.pb.js. Not a hook file itself (no .pb.js).
 *
 * Counts failed attempts in PocketBase's in-memory store. Nothing is written to disk, and a
 * restart clears all counters (also the way to lift a lock early).
 */

/** Failed attempts within the window, or 0 when the window has passed. */
function failures(key, windowMs) {
  const entry = $app.store().get(key);
  if (!entry || Date.now() - entry.last > windowMs) return 0;
  return entry.count;
}

/** Counts one failed attempt; the window restarts with every failure. */
function fail(key, windowMs) {
  const count = failures(key, windowMs) + 1;
  $app.store().set(key, { count: count, last: Date.now() });
  return count;
}

function clear(key) {
  $app.store().remove(key);
}

module.exports = { failures: failures, fail: fail, clear: clear };
