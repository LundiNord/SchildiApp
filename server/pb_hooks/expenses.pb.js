/// <reference path="../pb_data/types.d.ts" />

/**
 * Expenses ("Auslagen", see pb_migrations/1765402000_expenses.js): the server writes the payer's
 * name and who reimbursed it when, so clients can't set them. Superusers (dashboard) may correct
 * a record by hand.
 *
 * Note: PocketBase runs each handler in its own context, so everything it needs is defined inside.
 */

onRecordCreateRequest((e) => {
  const auth = e.requestInfo().auth;
  if (!auth || !auth.isSuperuser()) {
    const record = e.record;
    record.set("payerName", auth ? auth.getString("name") || auth.getString("email") : "");
    record.set("reimbursed", false);
    record.set("reimbursedAt", "");
    record.set("reimbursedByName", "");
  }
  e.next();
}, "expenses");

onRecordUpdateRequest((e) => {
  const auth = e.requestInfo().auth;
  if (!auth || !auth.isSuperuser()) {
    const record = e.record;
    const before = record.original();
    record.set("payerName", before.getString("payerName"));
    const was = before.getBool("reimbursed");
    const now = record.getBool("reimbursed");
    if (now && !was) {
      record.set("reimbursedAt", new DateTime());
      record.set("reimbursedByName", auth ? auth.getString("name") || auth.getString("email") : "");
    } else if (!now) {
      record.set("reimbursedAt", "");
      record.set("reimbursedByName", "");
    } else {
      record.set("reimbursedAt", before.get("reimbursedAt"));
      record.set("reimbursedByName", before.getString("reimbursedByName"));
    }
  }
  e.next();
}, "expenses");
