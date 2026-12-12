/// <reference path="../pb_data/types.d.ts" />

/**
 * Web Push for chat messages (see pb_migrations/1765400900_push.js and server/push).
 * - GET /api/schildi/push/key: the public VAPID key the browser subscribes with (empty = push off)
 * - Saving a subscription: only push services of the browsers; one browser belongs to one account
 * - A new chat message: notifications to everyone in the chat except the author
 * - POST /api/schildi/push/expired: the push container reports subscriptions the browser dropped
 * Helpers live in push_lib.js.
 */

routerAdd("GET", "/api/schildi/push/key", (e) => {
  const publicKey = ($os.getenv("VAPID_PUBLIC_KEY") || "").trim();
  const enabled = !!publicKey && !!$os.getenv("PUSH_URL") && !!$os.getenv("PUSH_SECRET");
  return e.json(200, { publicKey: enabled ? publicKey : "" });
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
  // A browser belongs to whoever logged in last: drop its subscription for another account
  const same = $app.findRecordsByFilter("push_subscriptions", "endpoint = {:endpoint}", "", 0, 0, {
    endpoint: e.record.getString("endpoint"),
  });
  for (const old of same) $app.delete(old);
  e.next();
}, "push_subscriptions");

onRecordAfterCreateSuccess((e) => {
  e.next();
  try {
    const lib = require(`${__hooks}/push_lib.js`);
    const chat = $app.findRecordById("chats", e.record.getString("chat"));
    const author = e.record.getString("author");
    const notifications = lib.recipientsFor(chat, author).map((sub) => ({
      endpoint: sub.getString("endpoint"),
      keys: { p256dh: sub.getString("p256dh"), auth: sub.getString("auth") },
      payload: lib.notificationFor(chat, e.record, sub.getString("lang") || "de"),
    }));
    lib.send(notifications);
  } catch (err) {
    console.log("push: skipped:", err);
  }
}, "messages");
