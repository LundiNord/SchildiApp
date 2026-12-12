/// <reference path="../pb_data/types.d.ts" />

/**
 * Live locations of tutors (see pb_migrations/1765400000_init_schildi.js).
 * - Saving: the record's id is the tutor's id, the name comes from the account, and sharing ends
 *   at most 3 hours from now (live_lib.js)
 * - Every minute: expired locations are deleted, so no old position stays on the server
 * - Starting to share (not each position update) notifies everyone who turned that on
 */

onRecordCreateRequest((e) => {
  // One record per tutor, under the tutor's own id: the app updates it by that id
  e.record.set("id", e.record.getString("user"));
  const lib = require(`${__hooks}/live_lib.js`);
  lib.checkLive(e);
  lib.announceStart(e.record);
}, "live_locations");

onRecordUpdateRequest((e) => {
  // Still there but run out (the cleanup runs once a minute): sharing again counts as a start
  const wasOver = e.record.original().getDateTime("until").unix() * 1000 <= Date.now();
  const lib = require(`${__hooks}/live_lib.js`);
  lib.checkLive(e);
  if (wasOver) lib.announceStart(e.record);
}, "live_locations");

cronAdd("live_locations_cleanup", "* * * * *", () => {
  try {
    const old = $app.findRecordsByFilter("live_locations", "until <= @now", "", 0, 0);
    for (const record of old) $app.delete(record);
  } catch (err) {
    console.log("live: cleanup failed:", err);
  }
});
