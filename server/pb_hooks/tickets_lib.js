/// <reference path="../pb_data/types.d.ts" />

/**
 * Helpers for pb_hooks/tickets.pb.js. Not a hook file itself (no .pb.js), loaded with require
 * inside each handler, since PocketBase runs every handler in its own context.
 */

/** Writes amount and collector name on payment; keeps them once paid; clears them when unpaid. */
function setPayment(e) {
  const auth = e.requestInfo().auth;
  // Superusers (dashboard) may correct a record by hand
  if (auth && auth.isSuperuser()) return;
  const record = e.record;
  const before = record.isNew() ? null : record.original();
  // Only the server marks PayPal reservations (POST /api/schildi/tickets/paypal)
  record.set("paypal", before ? before.getBool("paypal") : false);
  record.set("paypalReminded", before ? before.getBool("paypalReminded") : false);
  // A paid ticket no longer runs out, also not when it's marked unpaid again by mistake
  record.set("paypalUntil", before && !record.getBool("paid") ? before.getString("paypalUntil") : "");
  if (!record.getBool("paid")) {
    record.set("paidCents", 0);
    record.set("collectorName", "");
    return;
  }
  if (before && before.getBool("paid")) {
    // Already paid: the record of that payment stays as it was
    record.set("paidCents", before.getInt("paidCents"));
    record.set("collectorName", before.getString("collectorName"));
    return;
  }
  // PayPal money goes to the admins' PayPal account, so only they can confirm it arrived
  if (record.getString("method") === "paypal" && (!auth || auth.getString("role") !== "admin")) {
    throw new ForbiddenError("Nur Admins können PayPal-Zahlungen bestätigen.");
  }
  let price = 0;
  try {
    price = $app.findRecordById("ticket_offers", record.getString("offer")).getInt("priceCents");
  } catch (_) {}
  let collector = "";
  const collectorId = record.getString("collectedBy");
  if (collectorId) {
    try {
      collector = $app.findRecordById("users", collectorId).getString("name");
    } catch (_) {}
  }
  record.set("paidCents", price);
  record.set("collectorName", collector);
}

/** PAYPAL_LINK from server/.env, e.g. https://paypal.me/name; empty = PayPal off. */
function paypalLink() {
  const link = ($os.getenv("PAYPAL_LINK") || "").trim();
  return /^https:\/\//.test(link) ? link : "";
}

/** Same alphabet as newTicketCode() in the app: 10 characters without easily confused ones. */
function newTicketCode() {
  const alphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 10; i++) code += alphabet[Math.floor(Math.random() * alphabet.length)];
  return code;
}

/**
 * Refuses a new ticket once its offer is sold out (capacity 0 or empty: no limit). The app checks
 * this too, but several tutors selling at once (or an old app) could go past it. Not atomic: two
 * sales in the same instant may both get the last place, which is fine at this scale.
 */
function checkCapacity(e) {
  const auth = e.requestInfo().auth;
  if (auth && auth.isSuperuser()) return;
  const offerId = e.record.getString("offer");
  let capacity = 0;
  try {
    capacity = $app.findRecordById("ticket_offers", offerId).getInt("capacity");
  } catch (_) {
    return; // no such offer: the relation check refuses it
  }
  if (capacity <= 0) return;
  if ($app.countRecords("tickets", $dbx.hashExp({ offer: offerId })) >= capacity) {
    throw new BadRequestError("Dieses Angebot ist ausverkauft.");
  }
}

/** How long an unpaid PayPal reservation holds its place, and when its Ersti is reminded */
const PAYPAL_HOLD_MS = 4 * 60 * 60 * 1000;
const PAYPAL_REMIND_BEFORE_MS = 60 * 60 * 1000;

/** A time as PocketBase stores dates ("2026-10-12 14:00:00.000Z"), also for filters */
const pbDate = (ms) => new Date(ms).toISOString().replace("T", " ");

/** Until when a PayPal reservation made now holds its place */
function paypalUntil(now) {
  return pbDate(now + PAYPAL_HOLD_MS);
}

const EXPIRY_TEXTS = {
  de: {
    title: "Deine PayPal-Reservierung läuft ab",
    body: (offer) =>
      `${offer}: Noch nicht bezahlt? Dann schick das Geld in der nächsten Stunde, sonst wird die Reservierung storniert.`,
  },
  en: {
    title: "Your PayPal reservation is running out",
    body: (offer) => `${offer}: Not paid yet? Send the money within the next hour, or the reservation is cancelled.`,
  },
};

/**
 * Runs every minute: reminds Erstis an hour before their unpaid PayPal reservation runs out, and
 * deletes the ones that ran out, so their places are free again. Returns what it did (for tests).
 */
function expirePaypal(now) {
  const done = { reminded: [], expired: [] };
  const open = "paypal = true && paid = false && paypalUntil != ''";

  // Not for ones already over (e.g. after the server was down): they are just deleted below
  const due = $app.findRecordsByFilter(
    "tickets",
    `${open} && paypalReminded = false && paypalUntil > {:now} && paypalUntil <= {:soon}`,
    "",
    0,
    0,
    { now: pbDate(now), soon: pbDate(now + PAYPAL_REMIND_BEFORE_MS) },
  );
  const notifications = [];
  for (const ticket of due) {
    try {
      // Marked first: a failing push service must not lead to the same reminder every minute
      ticket.set("paypalReminded", true);
      $app.saveNoValidate(ticket);
      done.reminded.push(ticket.id);
      const userId = ticket.getString("user");
      if (!userId) continue;
      let offer = "";
      try {
        offer = $app.findRecordById("ticket_offers", ticket.getString("offer")).getString("title");
      } catch (_) {}
      const push = require(`${__hooks}/push_lib.js`);
      const subs = $app.findRecordsByFilter("push_subscriptions", "user = {:user}", "", 0, 0, { user: userId });
      for (const sub of subs) {
        const t = EXPIRY_TEXTS[sub.getString("lang")] || EXPIRY_TEXTS.de;
        const endpoint = sub.getString("endpoint");
        const payload = {
          title: t.title,
          body: t.body(offer || "Ticket"),
          path: "/ersti/tickets",
          tag: `paypal-${ticket.id}`,
        };
        notifications.push(
          push.isFcmEndpoint(endpoint)
            ? { endpoint, payload }
            : { endpoint, keys: { p256dh: sub.getString("p256dh"), auth: sub.getString("auth") }, payload },
        );
      }
    } catch (err) {
      console.log("tickets: PayPal reminder failed:", err);
    }
  }
  if (notifications.length > 0) require(`${__hooks}/push_lib.js`).send(notifications);

  const over = $app.findRecordsByFilter("tickets", `${open} && paypalUntil <= {:now}`, "", 0, 0, { now: pbDate(now) });
  for (const ticket of over) {
    try {
      $app.delete(ticket);
      done.expired.push(ticket.id);
    } catch (err) {
      console.log("tickets: PayPal reservation not deleted:", err);
    }
  }
  return done;
}

module.exports = { setPayment, checkCapacity, paypalLink, newTicketCode, paypalUntil, expirePaypal };
