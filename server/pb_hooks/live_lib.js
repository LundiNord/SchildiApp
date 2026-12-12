/// <reference path="../pb_data/types.d.ts" />

/** Helpers for pb_hooks/live.pb.js (loaded with require() inside handlers). */

const MAX_SHARE_MS = 3 * 60 * 60 * 1000;

/** Sharing ends at most 3 hours from now; the name comes from the account. */
function checkLive(e) {
  // Admins in the dashboard may fix anything by hand
  if (e.hasSuperuserAuth()) return e.next();
  const until = e.record.getDateTime("until").unix() * 1000;
  const now = Date.now();
  // A minute of slack for clocks that differ a little
  if (!(until > now) || until > now + MAX_SHARE_MS + 60 * 1000) {
    throw new BadRequestError("Standort teilen geht höchstens 3 Stunden am Stück.");
  }
  e.record.set("name", e.auth ? e.auth.getString("name") : "");
  e.record.set("label", e.record.getString("label").trim());
  e.next();
}

module.exports = { checkLive };
