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

/**
 * PayPal (PAYPAL_LINK in server/.env; empty = off):
 * - GET /api/schildi/tickets/paypal: the link for the app, { link: "" } when off.
 * - POST /api/schildi/tickets/paypal { offer }: reserves a ticket for the logged-in account that
 *   it pays with PayPal. Its code is the note the admins look for in PayPal before they mark it
 *   paid. An account that already has a ticket for the offer gets that one back.
 * - Unpaid reservations hold their place for 4 hours (paypalUntil). An hour before, the Ersti
 *   gets a push reminder; then the cron job below deletes the reservation.
 */
routerAdd(
  "GET",
  "/api/schildi/tickets/paypal",
  (e) => e.json(200, { link: require(`${__hooks}/tickets_lib.js`).paypalLink() }),
  $apis.requireAuth(),
);

routerAdd(
  "POST",
  "/api/schildi/tickets/paypal",
  (e) => {
    const lib = require(`${__hooks}/tickets_lib.js`);
    if (!lib.paypalLink()) throw new BadRequestError("PayPal ist auf diesem Server nicht eingerichtet.");
    const user = e.auth;
    if (!user || user.collection().name !== "users") throw new ForbiddenError("Bitte melde dich an.");
    const offerId = String(e.requestInfo().body.offer || "");
    let offer;
    try {
      offer = e.app.findRecordById("ticket_offers", offerId);
    } catch (_) {
      throw new BadRequestError("Dieses Angebot gibt es nicht.");
    }
    if (offer.getInt("priceCents") <= 0) throw new BadRequestError("Für dieses Angebot steht noch kein Preis fest.");

    let ticket;
    e.app.runInTransaction((txApp) => {
      const existing = txApp.findRecordsByFilter("tickets", "offer = {:offer} && user = {:user}", "", 1, 0, {
        offer: offer.id,
        user: user.id,
      });
      if (existing.length > 0) {
        ticket = existing[0];
        return;
      }
      const capacity = offer.getInt("capacity");
      if (capacity > 0) {
        const sold = txApp.findRecordsByFilter("tickets", "offer = {:offer}", "", 0, 0, { offer: offer.id });
        if (sold.length >= capacity) throw new BadRequestError("Dieses Angebot ist ausverkauft.");
      }
      ticket = new Record(txApp.findCollectionByNameOrId("tickets"));
      ticket.set("offer", offer.id);
      ticket.set("user", user.id);
      ticket.set("holderName", (user.getString("name") || "Ersti").slice(0, 100));
      ticket.set("paid", false);
      ticket.set("paypal", true);
      ticket.set("paypalUntil", lib.paypalUntil(Date.now()));
      // Codes are unique; on the rare clash, try another
      for (let i = 0; ; i++) {
        ticket.set("code", lib.newTicketCode());
        try {
          txApp.save(ticket);
          break;
        } catch (err) {
          if (i >= 4) throw err;
        }
      }
    });
    return e.json(200, ticket);
  },
  $apis.requireAuth(),
);

cronAdd("paypal_reservations", "* * * * *", () => {
  try {
    require(`${__hooks}/tickets_lib.js`).expirePaypal(Date.now());
  } catch (err) {
    console.log("tickets: PayPal expiry skipped:", err);
  }
});
