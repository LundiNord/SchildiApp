/// <reference path="../pb_data/types.d.ts" />

/**
 * Admins clean up registrations in the app (src/app/admin/users.tsx): they may delete tutor and
 * Ersti accounts, but not other admins, so no admin can lock the others out. Everyone can still
 * delete their own account. Tickets and messages of a deleted account go with it (cascade).
 */

migrate(
  (app) => {
    const users = app.findCollectionByNameOrId("users");
    users.deleteRule = 'id = @request.auth.id || (@request.auth.role = "admin" && role != "admin")';
    app.save(users);
  },
  (app) => {
    const users = app.findCollectionByNameOrId("users");
    users.deleteRule = "id = @request.auth.id";
    app.save(users);
  },
);
