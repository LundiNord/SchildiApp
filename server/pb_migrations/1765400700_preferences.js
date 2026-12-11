/// <reference path="../pb_data/types.d.ts" />

/**
 * What an Ersti tells the organisers when first opening the app: alcohol, diet and a note.
 * A collection of its own because user records are visible to tutors and chat partners; this one
 * only to the Ersti and to admins. Every answer is voluntary ("unknown" = keine Angabe), since
 * declining alcohol can hint at religion. Deleted together with the account.
 */

const OWN = "user = @request.auth.id";
const ADMIN = '@request.auth.role = "admin"';

migrate(
  (app) => {
    const users = app.findCollectionByNameOrId("users");
    const preferences = new Collection({
      type: "base",
      name: "preferences",
      listRule: `${OWN} || ${ADMIN}`,
      viewRule: `${OWN} || ${ADMIN}`,
      createRule: '@request.auth.id != "" && @request.body.user = @request.auth.id',
      updateRule: `${OWN} && (@request.body.user:isset = false || @request.body.user = @request.auth.id)`,
      deleteRule: `${OWN} || ${ADMIN}`,
      fields: [
        { name: "user", type: "relation", collectionId: users.id, maxSelect: 1, required: true, cascadeDelete: true },
        { name: "alcohol", type: "select", values: ["yes", "no", "unknown"], maxSelect: 1, required: true },
        { name: "diet", type: "select", values: ["all", "vegetarian", "vegan", "unknown"], maxSelect: 1, required: true },
        { name: "note", type: "text", max: 500 },
        { name: "created", type: "autodate", onCreate: true, onUpdate: false },
        { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
      ],
      indexes: ["CREATE UNIQUE INDEX idx_preferences_user ON preferences (user)"],
    });
    app.save(preferences);
  },
  (app) => {
    app.delete(app.findCollectionByNameOrId("preferences"));
  },
);
