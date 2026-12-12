/// <reference path="../pb_data/types.d.ts" />

/**
 * How a ticket was paid: "cash" (to a tutor) or "card" (on the O-Phase card reader, Viva.com; the
 * money goes to the Fachschaft's bank account). Only the
 * method is stored, never card details. Empty on unpaid tickets; tickets paid before this field
 * existed count as cash in the app.
 */
migrate(
  (app) => {
    const tickets = app.findCollectionByNameOrId("tickets");
    tickets.fields.add(new SelectField({ name: "method", values: ["cash", "card"], maxSelect: 1 }));
    app.save(tickets);
  },
  (app) => {
    const tickets = app.findCollectionByNameOrId("tickets");
    tickets.fields.removeByName("method");
    app.save(tickets);
  },
);
