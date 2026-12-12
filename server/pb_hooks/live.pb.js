/// <reference path="../pb_data/types.d.ts" />

/**
 * Live locations of tutors (see pb_migrations/1765401600_live_locations.js).
 * - Saving: the record's id is the tutor's id, the name comes from the account, and sharing ends
 *   at most 3 hours from now (live_lib.js)
 * - Every minute: expired locations are deleted, so no old position stays on the server
 */

onRecordCreateRequest((e) => {
  // One record per tutor, under the tutor's own id: the app updates it by that id
  e.record.set("id", e.record.getString("user"));
  require(`${__hooks}/live_lib.js`).checkLive(e);
}, "live_locations");

onRecordUpdateRequest((e) => {
  require(`${__hooks}/live_lib.js`).checkLive(e);
}, "live_locations");

cronAdd("live_locations_cleanup", "* * * * *", () => {
  try {
    const old = $app.findRecordsByFilter("live_locations", "until <= @now", "", 0, 0);
    for (const record of old) $app.delete(record);
  } catch (err) {
    console.log("live: cleanup failed:", err);
  }
});
