/// <reference path="../pb_data/types.d.ts" />

/**
 * PayPal reservations run out (pb_hooks/tickets.pb.js): an unpaid one holds its place for 4 hours
 * (`paypalUntil`). An hour before, the Ersti gets a push reminder (`paypalReminded`), then the
 * reservation is deleted. Both fields are only set by the server, never by clients.
 * Reservations made before this migration get 4 hours from now.
 */
migrate(
  (app) => {
    const tickets = app.findCollectionByNameOrId("tickets");
    tickets.fields.add(new DateField({ name: "paypalUntil" }));
    tickets.fields.add(new BoolField({ name: "paypalReminded" }));
    app.save(tickets);

    const until = new Date(Date.now() + 4 * 60 * 60 * 1000).toISOString().replace("T", " ");
    for (const ticket of app.findRecordsByFilter("tickets", "paypal = true && paid = false", "", 0, 0)) {
      ticket.set("paypalUntil", until);
      app.saveNoValidate(ticket);
    }
  },
  (app) => {
    const tickets = app.findCollectionByNameOrId("tickets");
    tickets.fields.removeByName("paypalUntil");
    tickets.fields.removeByName("paypalReminded");
    app.save(tickets);
  },
);
