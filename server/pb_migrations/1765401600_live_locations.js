/// <reference path="../pb_data/types.d.ts" />

/**
 * Live locations: tutors share where they are during the campus tour, Stadtführung etc., so
 * Erstis can find their group (see pb_hooks/live.pb.js).
 * - One record per tutor, holding only the latest point. Nothing is kept as a track.
 * - until: sharing stops by itself then (at most 3 hours). Expired records are hidden by the
 *   rules at once and deleted by a job every minute; stopping in the app deletes the record.
 * - Visible to every logged-in account (Erstis and tutors), changed only by the tutor themself.
 */

const STAFF = '(@request.auth.role = "tutor" || @request.auth.role = "admin")';
const OWN = "user = @request.auth.id";

migrate(
  (app) => {
    const users = app.findCollectionByNameOrId("users");
    const live = new Collection({
      type: "base",
      name: "live_locations",
      listRule: '@request.auth.id != "" && until > @now',
      viewRule: '@request.auth.id != "" && until > @now',
      createRule: `${STAFF} && @request.body.user = @request.auth.id`,
      updateRule: `${STAFF} && ${OWN} && (@request.body.user:isset = false || @request.body.user = @request.auth.id)`,
      deleteRule: OWN,
      fields: [
        { name: "user", type: "relation", collectionId: users.id, maxSelect: 1, required: true, cascadeDelete: true },
        // Set by the server from the account, so Erstis see who it is
        { name: "name", type: "text", max: 100 },
        // What the group is doing, e.g. "Campus-Tour Gruppe A"
        { name: "label", type: "text", max: 60 },
        { name: "lat", type: "number", required: true, min: -90, max: 90 },
        { name: "lng", type: "number", required: true, min: -180, max: 180 },
        // Metres, as the phone reports it
        { name: "accuracy", type: "number", min: 0 },
        { name: "until", type: "date", required: true },
        { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
      ],
      indexes: ["CREATE UNIQUE INDEX idx_live_user ON live_locations (user)"],
    });
    app.save(live);
  },
  (app) => {
    app.delete(app.findCollectionByNameOrId("live_locations"));
  },
);
