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

/** One notification per tutor at most this often, however often they stop and start again */
const NOTIFY_GAP_MS = 30 * 60 * 1000;

const TEXTS = {
  de: { title: (name) => `${name} teilt den Standort`, body: "Auf der Karte ansehen" },
  en: { title: (name) => `${name} is sharing their location`, body: "See it on the map" },
};

/**
 * A tutor started sharing (a new record, or one whose time had run out): tell everyone who wants
 * it, except the tutor. Never throws: sharing must work even when push doesn't.
 */
function announceStart(record) {
  try {
    // Only a share that is actually running (an admin may save old ones in the dashboard)
    if (record.getDateTime("until").unix() * 1000 <= Date.now()) return;
    const userId = record.getString("user");
    const key = `live:notified:${userId}`;
    const last = $app.store().get(key);
    if (typeof last === "number" && Date.now() - last < NOTIFY_GAP_MS) return;
    $app.store().set(key, Date.now());

    const lib = require(`${__hooks}/push_lib.js`);
    const subs = $app.findRecordsByFilter("push_subscriptions", "live = true && user != {:user}", "", 0, 0, {
      user: userId,
    });
    const name = record.getString("name") || "Tutor:in";
    const label = record.getString("label");
    const notifications = [];
    for (const sub of subs) {
      const t = TEXTS[sub.getString("lang")] || TEXTS.de;
      const endpoint = sub.getString("endpoint");
      const payload = {
        title: t.title(name),
        body: label ? `${label} · ${t.body}` : t.body,
        path: "/live",
        tag: `live-${userId}`,
      };
      notifications.push(
        lib.isFcmEndpoint(endpoint)
          ? { endpoint, payload }
          : { endpoint, keys: { p256dh: sub.getString("p256dh"), auth: sub.getString("auth") }, payload },
      );
    }
    lib.send(notifications);
  } catch (err) {
    console.log("live: start not announced:", err);
  }
}

module.exports = { checkLive, announceStart };
