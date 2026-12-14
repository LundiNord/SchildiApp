/// <reference path="../pb_data/types.d.ts" />

/**
 * Push for chat messages (see pb_migrations/1765400000_init_schildi.js and server/push):
 * Web Push for browsers, Firebase Cloud Messaging for the native Android app.
 * - GET /api/schildi/push/key: the public VAPID key the browser subscribes with (empty = web push off)
 *   and whether the Android app can turn push on, through Firebase or through UnifiedPush
 * - Saving a subscription: only push services of the browsers; one browser belongs to one account
 * - A new chat message: notifications to everyone in the chat except the author
 *   (reminders before programme items and news: reminders.pb.js; tutors sharing their location: live.pb.js)
 * - POST /api/schildi/push/expired: the push container reports subscriptions the browser dropped
 * Helpers live in push_lib.js.
 */

routerAdd("GET", "/api/schildi/push/key", (e) => {
  const publicKey = ($os.getenv("VAPID_PUBLIC_KEY") || "").trim();
  const container = !!$os.getenv("PUSH_URL") && !!$os.getenv("PUSH_SECRET");
  return e.json(200, {
    publicKey: container && publicKey ? publicKey : "",
    android: container && !!($os.getenv("PUSH_ANDROID") || "").trim(),
    // Needs no keys: the push container encrypts for the distributor itself
    unifiedPush: container,
  });
});

routerAdd("POST", "/api/schildi/push/expired", (e) => {
  const secret = $os.getenv("PUSH_SECRET") || "";
  const given = String(e.request.header.get("Authorization") || "").replace(/^Bearer /, "");
  if (!secret || given !== secret) throw new ForbiddenError("");
  const endpoints = (e.requestInfo().body || {}).endpoints || [];
  let removed = 0;
  for (let i = 0; i < endpoints.length && i < 1000; i++) {
    const found = $app.findRecordsByFilter("push_subscriptions", "endpoint = {:endpoint}", "", 1, 0, {
      endpoint: String(endpoints[i]),
    });
    for (const sub of found) {
      $app.delete(sub);
      removed++;
    }
  }
  return e.json(200, { removed });
});

onRecordCreateRequest((e) => {
  const lib = require(`${__hooks}/push_lib.js`);
  if (!lib.isPushEndpoint(e.record.getString("endpoint"))) {
    throw new BadRequestError("Dieser Push-Dienst wird nicht unterstützt.");
  }
  // Browsers and UnifiedPush need their keys, so only they can read the message; Firebase has none
  if (!lib.isFcmEndpoint(e.record.getString("endpoint"))) {
    if (!e.record.getString("p256dh") || !e.record.getString("auth")) {
      throw new BadRequestError("Dieser Push-Dienst wird nicht unterstützt.");
    }
  } else {
    e.record.set("p256dh", "");
    e.record.set("auth", "");
  }
  // Reminders, news and shared locations start on; older app versions don't send these fields
  const body = e.requestInfo().body || {};
  if (body.events === undefined) e.record.set("events", true);
  if (body.news === undefined) e.record.set("news", true);
  if (body.live === undefined) e.record.set("live", true);
  // A browser belongs to whoever logged in last: drop its subscription for another account.
  // Only for a request the rules will accept (they run after this hook), so nobody can remove
  // someone else's subscription with a request that then fails.
  const auth = e.requestInfo().auth;
  if (auth && (auth.isSuperuser() || e.record.getString("user") === auth.id)) {
    const same = $app.findRecordsByFilter("push_subscriptions", "endpoint = {:endpoint}", "", 0, 0, {
      endpoint: e.record.getString("endpoint"),
    });
    for (const old of same) $app.delete(old);
  }
  e.next();
}, "push_subscriptions");

onRecordAfterCreateSuccess((e) => {
  e.next();
  try {
    const lib = require(`${__hooks}/push_lib.js`);
    const chat = $app.findRecordById("chats", e.record.getString("chat"));
    const author = e.record.getString("author");
    const notifications = lib.recipientsFor(chat, author).map((sub) => {
      const endpoint = sub.getString("endpoint");
      const payload = lib.notificationFor(chat, e.record, sub.getString("lang") || "de");
      if (lib.isFcmEndpoint(endpoint)) return { endpoint, payload };
      return { endpoint, keys: { p256dh: sub.getString("p256dh"), auth: sub.getString("auth") }, payload };
    });
    lib.send(notifications);
  } catch (err) {
    console.log("push: skipped:", err);
  }
}, "messages");
