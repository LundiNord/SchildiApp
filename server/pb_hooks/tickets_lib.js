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
  if (!record.getBool("paid")) {
    record.set("paidCents", 0);
    record.set("collectorName", "");
    return;
  }
  const before = record.isNew() ? null : record.original();
  if (before && before.getBool("paid")) {
    // Already paid: the record of that payment stays as it was
    record.set("paidCents", before.getInt("paidCents"));
    record.set("collectorName", before.getString("collectorName"));
    return;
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

module.exports = { setPayment, checkCapacity };
