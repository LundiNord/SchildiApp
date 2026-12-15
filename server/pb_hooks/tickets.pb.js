/// <reference path="../pb_data/types.d.ts" />

/**
 * Paid tickets are the O-Phase's financial records (see pb_migrations/1765400000_init_schildi.js):
 * - On payment the server writes the amount (the offer's price then) and the collecting tutor's
 *   name into the ticket. Clients can't set or change them; marking a ticket unpaid clears them.
 * - Deleting an account keeps its paid tickets for the accounts, without the person's name
 *   ("Gelöschtes Konto"), and deletes its unpaid ones.
 * - An offer with paid tickets can't be deleted, not even in the dashboard.
 * - No new tickets once an offer is sold out (its capacity, if set).
 *
 * Note: PocketBase runs each handler in its own context, so everything it needs is defined inside.
 */

onRecordCreateRequest((e) => {
  const lib = require(`${__hooks}/tickets_lib.js`);
  lib.checkCapacity(e);
  lib.setPayment(e);
  e.next();
}, "tickets");

onRecordUpdateRequest((e) => {
  require(`${__hooks}/tickets_lib.js`).setPayment(e);
  e.next();
}, "tickets");

// Any account deletion (own, by an admin, in the dashboard): keep the paid tickets, without the name
onRecordDelete((e) => {
  const tickets = e.app.findRecordsByFilter("tickets", "user = {:user}", "", 0, 0, { user: e.record.id });
  for (const ticket of tickets) {
    if (ticket.getBool("paid")) {
      ticket.set("user", "");
      ticket.set("holderName", "Gelöschtes Konto");
      e.app.saveNoValidate(ticket);
    } else {
      e.app.delete(ticket);
    }
  }
  e.next();
}, "users");

onRecordDelete((e) => {
  const paid = e.app.findRecordsByFilter("tickets", "offer = {:offer} && paid = true", "", 1, 0, {
    offer: e.record.id,
  });
  if (paid.length > 0) {
    throw new BadRequestError("Für dieses Angebot gibt es bezahlte Tickets. Es bleibt für die Abrechnung erhalten.");
  }
  e.next();
}, "ticket_offers");
