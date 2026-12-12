/// <reference path="../pb_data/types.d.ts" />

/**
 * Notifications besides chat (see pb_migrations/1765400000_init_schildi.js and reminders_lib.js):
 * - every minute: reminders 30 minutes before programme items, to devices with "events" on.
 *   Needs the O-Phase's start date in the "ophase" collection (dashboard).
 * - a new announcement: a notification to devices with "news" on.
 * Push must be set up (see README); without it nothing goes out and nothing fails.
 */

cronAdd("event_reminders", "* * * * *", () => {
  try {
    require(`${__hooks}/reminders_lib.js`).remindEvents(Date.now());
  } catch (err) {
    console.log("reminders: skipped:", err);
  }
});

// Only announcements posted through the API (app or dashboard), not ones a migration adds
onRecordCreateRequest((e) => {
  e.next();
  try {
    const auth = e.requestInfo().auth;
    require(`${__hooks}/reminders_lib.js`).announce(e.record, auth && !auth.isSuperuser() ? auth.id : "");
  } catch (err) {
    console.log("news push: skipped:", err);
  }
}, "announcements");
