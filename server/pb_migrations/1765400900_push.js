/// <reference path="../pb_data/types.d.ts" />

/**
 * Push subscriptions: one per browser, installed web app or Android app that turned on notifications.
 * Only the account itself sees and manages its subscriptions. pb_hooks/push.pb.js sends to them
 * when a chat message arrives; the push container (push/) encrypts and delivers.
 * - endpoint: the browser maker's push address (only known push services are accepted),
 *   or "fcm:" and the Firebase token of the Android app
 * - p256dh, auth: the browser's keys, so only that browser can read the message (empty for Android)
 * - lang: language of the texts in the notification
 * - alle: also notify for the open chat "Alle" (off by default: it can be busy)
 */

const OWN = "user = @request.auth.id";

migrate(
  (app) => {
    const users = app.findCollectionByNameOrId("users");
    const subs = new Collection({
      type: "base",
      name: "push_subscriptions",
      listRule: OWN,
      viewRule: OWN,
      createRule: '@request.auth.id != "" && @request.body.user = @request.auth.id',
      updateRule: `${OWN} && (@request.body.user:isset = false || @request.body.user = @request.auth.id) && @request.body.endpoint:isset = false`,
      deleteRule: OWN,
      fields: [
        { name: "user", type: "relation", collectionId: users.id, maxSelect: 1, required: true, cascadeDelete: true },
        { name: "endpoint", type: "text", required: true, max: 1000 },
        { name: "p256dh", type: "text", max: 200 },
        { name: "auth", type: "text", max: 100 },
        { name: "lang", type: "select", values: ["de", "en"], maxSelect: 1 },
        { name: "alle", type: "bool" },
        { name: "created", type: "autodate", onCreate: true, onUpdate: false },
        { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
      ],
      indexes: ["CREATE UNIQUE INDEX idx_push_endpoint ON push_subscriptions (endpoint)"],
    });
    app.save(subs);
  },
  (app) => {
    app.delete(app.findCollectionByNameOrId("push_subscriptions"));
  },
);
