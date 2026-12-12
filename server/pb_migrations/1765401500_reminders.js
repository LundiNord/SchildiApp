/// <reference path="../pb_data/types.d.ts" />

/**
 * Notifications besides chat (see pb_hooks/reminders.pb.js):
 * - push_subscriptions.events: a reminder 30 minutes before every programme item with a start time
 * - push_subscriptions.news: a notification for every new announcement ("Neuigkeiten")
 *   Both start on, also for subscriptions that exist already; each device turns them off itself.
 * - ophase: one record with the O-Phase's start date (the Monday, "2027-04-12"), set by an admin
 *   in the dashboard each semester. The weekly plan only knows weekdays; this turns them into dates.
 *   Readable by everyone, so the app can show dates too.
 * - events.reminded: the date a reminder went out for this item, so it goes out only once
 *   (hidden: only the server needs it)
 */

migrate(
  (app) => {
    const subs = app.findCollectionByNameOrId("push_subscriptions");
    subs.fields.add(new BoolField({ name: "events" }));
    subs.fields.add(new BoolField({ name: "news" }));
    app.save(subs);
    app.db().newQuery("UPDATE push_subscriptions SET events = TRUE, news = TRUE").execute();

    const events = app.findCollectionByNameOrId("events");
    events.fields.add(new TextField({ name: "reminded", max: 10, hidden: true }));
    app.save(events);

    const ophase = new Collection({
      type: "base",
      name: "ophase",
      listRule: "",
      viewRule: "",
      createRule: null,
      updateRule: null,
      deleteRule: null,
      fields: [
        // The O-Phase's Monday as YYYY-MM-DD; empty = no reminders
        { name: "start", type: "text", max: 10, pattern: "^\\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\\d|3[01])$" },
        { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
      ],
    });
    app.save(ophase);
    app.save(new Record(ophase));
  },
  (app) => {
    app.delete(app.findCollectionByNameOrId("ophase"));
    const events = app.findCollectionByNameOrId("events");
    events.fields.removeByName("reminded");
    app.save(events);
    const subs = app.findCollectionByNameOrId("push_subscriptions");
    subs.fields.removeByName("events");
    subs.fields.removeByName("news");
    app.save(subs);
  },
);
