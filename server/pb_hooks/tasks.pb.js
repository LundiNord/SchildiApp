/// <reference path="../pb_data/types.d.ts" />

/**
 * Tasks of the tutors (see pb_migrations/1765400000_init_schildi.js): whoever is added to a task,
 * when it is created or later, gets a push notification that opens the "Aufgaben" tab. Not the
 * person who assigned them, and not for tasks that are already done. Helpers: tasks_lib.js.
 */

onRecordCreateRequest((e) => {
  e.next();
  require(`${__hooks}/tasks_lib.js`).notifyAssigned(e.record, null, e.auth);
}, "tasks");

onRecordUpdateRequest((e) => {
  const lib = require(`${__hooks}/tasks_lib.js`);
  const before = lib.idsOf(e.record.original().get("assignees"));
  e.next();
  lib.notifyAssigned(e.record, before, e.auth);
}, "tasks");
