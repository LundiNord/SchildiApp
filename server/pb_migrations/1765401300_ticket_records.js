/// <reference path="../pb_data/types.d.ts" />

/**
 * Paid tickets are financial records (see pb_hooks/tickets.pb.js):
 * - `paidCents` and `collectorName`: the amount and the collecting tutor's name, written by the
 *   server at payment time, so later price changes and deleted tutor accounts don't change them.
 * - Deleting an account no longer deletes its tickets (`user` stops cascading): the hook keeps
 *   paid ones without the name and deletes unpaid ones.
 * Paid tickets from before get their offer's current price and their collector's current name.
 */
migrate(
  (app) => {
    const tickets = app.findCollectionByNameOrId("tickets");
    tickets.fields.getByName("user").cascadeDelete = false;
    tickets.fields.add(new NumberField({ name: "paidCents", min: 0, onlyInt: true }));
    tickets.fields.add(new TextField({ name: "collectorName", max: 100 }));
    app.save(tickets);

    for (const ticket of app.findRecordsByFilter("tickets", "paid = true", "", 0, 0)) {
      try {
        ticket.set("paidCents", app.findRecordById("ticket_offers", ticket.getString("offer")).getInt("priceCents"));
      } catch (_) {}
      const collector = ticket.getString("collectedBy");
      if (collector) {
        try {
          ticket.set("collectorName", app.findRecordById("users", collector).getString("name"));
        } catch (_) {}
      }
      app.saveNoValidate(ticket);
    }
  },
  (app) => {
    const tickets = app.findCollectionByNameOrId("tickets");
    tickets.fields.getByName("user").cascadeDelete = true;
    tickets.fields.removeByName("paidCents");
    tickets.fields.removeByName("collectorName");
    app.save(tickets);
  },
);
