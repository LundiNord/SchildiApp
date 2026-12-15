/// <reference path="../pb_data/types.d.ts" />

/**
 * PayPal for tickets (pb_hooks/tickets.pb.js): an Ersti reserves a ticket with `paypal` set,
 * sends the money with the PayPal link from PAYPAL_LINK (server/.env) and writes the ticket code
 * into the note. An admin finds the code in PayPal and marks the ticket paid with method "paypal".
 * - `paypal` is only set by the server (POST /api/schildi/tickets/paypal), never by clients.
 * - Erstis may cancel their own PayPal reservation while it is unpaid.
 */
const STAFF = '(@request.auth.role = "tutor" || @request.auth.role = "admin")';

migrate(
  (app) => {
    const tickets = app.findCollectionByNameOrId("tickets");
    const method = tickets.fields.getByName("method");
    method.values = ["cash", "card", "paypal"];
    tickets.fields.add(new BoolField({ name: "paypal" }));
    tickets.deleteRule = `${STAFF} || (user != "" && user = @request.auth.id && paid = false && paypal = true)`;
    app.save(tickets);
  },
  (app) => {
    const tickets = app.findCollectionByNameOrId("tickets");
    tickets.fields.removeByName("paypal");
    tickets.fields.getByName("method").values = ["cash", "card"];
    tickets.deleteRule = STAFF;
    app.save(tickets);
  },
);
