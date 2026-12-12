/// <reference path="../pb_data/types.d.ts" />

/**
 * Abuse protection, part 2: stops guessing passwords. Part 1 (per-IP rate limits) is
 * pb_migrations/1765400000_init_schildi.js; guessing sign-up codes is in signup_code.pb.js.
 *
 * After 10 wrong passwords for the same login name (also for dashboard superusers), further
 * attempts are refused for 15 minutes, from any IP. It works per account, so it also catches
 * guessing spread over many addresses, and a crowded lecture hall on one IP is not affected.
 * A successful login resets the counter.
 *
 * Note: PocketBase runs each handler in its own context, so helpers come from abuse_lib.js.
 */
onRecordAuthWithPasswordRequest((e) => {
  const lib = require(`${__hooks}/abuse_lib.js`);
  const WINDOW = 15 * 60 * 1000;
  const key = `login:${e.collection.name}:${String(e.identity || "").trim().toLowerCase()}`;

  if (lib.failures(key, WINDOW) >= 10) {
    throw new TooManyRequestsError("Zu viele falsche Anmeldeversuche. Bitte warte 15 Minuten.");
  }
  try {
    e.next();
  } catch (err) {
    lib.fail(key, WINDOW);
    throw err;
  }
  lib.clear(key);
});
