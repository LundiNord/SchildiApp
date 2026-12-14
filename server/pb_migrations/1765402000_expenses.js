/// <reference path="../pb_data/types.d.ts" />

/**
 * "Auslagen": what tutors buy for the O-Phase with their own money (e.g. Brötchen and Aufstrich
 * for the breakfast), and whether they got it back.
 * - Tutors and admins enter their own; each tutor sees only their own, admins see all.
 * - A tutor may change or delete their own while it isn't reimbursed yet.
 * - Only admins mark one as reimbursed. Who did that and when, and the payer's name, are written by
 *   the server (pb_hooks/expenses.pb.js), so they stay correct even if an account is deleted later.
 * - The receipt photo is a protected file: only the payer and admins can open it (with a file token).
 */

const STAFF = '(@request.auth.role = "tutor" || @request.auth.role = "admin")';
const ADMIN = '@request.auth.role = "admin"';
const OWN = "user = @request.auth.id";
const NOT_REIMBURSING = "(@request.body.reimbursed:isset = false || @request.body.reimbursed = false)";

migrate(
  (app) => {
    const users = app.findCollectionByNameOrId("users");
    const events = app.findCollectionByNameOrId("events");
    const expenses = new Collection({
      type: "base",
      name: "expenses",
      listRule: `${OWN} || ${ADMIN}`,
      viewRule: `${OWN} || ${ADMIN}`,
      createRule: `${STAFF} && @request.body.user = @request.auth.id && ${NOT_REIMBURSING}`,
      updateRule:
        `${ADMIN} || (${OWN} && reimbursed = false && ${NOT_REIMBURSING}` +
        " && (@request.body.user:isset = false || @request.body.user = @request.auth.id))",
      deleteRule: `${ADMIN} || (${OWN} && reimbursed = false)`,
      fields: [
        // Not cascading: a deleted account's expenses stay for the accounts, with payerName
        { name: "user", type: "relation", collectionId: users.id, maxSelect: 1, cascadeDelete: false },
        { name: "payerName", type: "text", max: 100 },
        { name: "title", type: "text", required: true, max: 200 },
        { name: "shop", type: "text", max: 100 },
        { name: "amountCents", type: "number", required: true, min: 1, max: 10000000, onlyInt: true },
        // Day of purchase, stored at 12:00 UTC so it's the same day everywhere
        { name: "date", type: "date", required: true },
        { name: "event", type: "relation", collectionId: events.id, maxSelect: 1, cascadeDelete: false },
        { name: "note", type: "text", max: 1000 },
        {
          name: "receipt",
          type: "file",
          maxSelect: 1,
          maxSize: 10 * 1024 * 1024,
          mimeTypes: ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif", "application/pdf"],
          protected: true,
        },
        { name: "reimbursed", type: "bool" },
        { name: "reimbursedAt", type: "date" },
        { name: "reimbursedByName", type: "text", max: 100 },
        { name: "created", type: "autodate", onCreate: true, onUpdate: false },
        { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
      ],
      indexes: ["CREATE INDEX idx_expenses_user ON expenses (user)"],
    });
    app.save(expenses);
  },
  (app) => {
    app.delete(app.findCollectionByNameOrId("expenses"));
  },
);
