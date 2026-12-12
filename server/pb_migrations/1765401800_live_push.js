/// <reference path="../pb_data/types.d.ts" />

/**
 * Push when a tutor starts sharing their location (pb_hooks/live.pb.js): devices choose it with
 * push_subscriptions.live. On for devices that already have push on, like reminders and news.
 */

migrate(
  (app) => {
    const subs = app.findCollectionByNameOrId("push_subscriptions");
    subs.fields.add(new BoolField({ name: "live" }));
    app.save(subs);
    app.db().newQuery("UPDATE push_subscriptions SET live = TRUE").execute();
  },
  (app) => {
    const subs = app.findCollectionByNameOrId("push_subscriptions");
    subs.fields.removeByName("live");
    app.save(subs);
  },
);
