/// <reference path="../pb_data/types.d.ts" />

/**
 * Ticket prices for the O-Phase (cash, see the ticket screens):
 * - O-Phasen-Beitrag (Grundbeitrag) 5 €, Bouldern 10 € (both from the week plan seed, price was 0)
 * - New offers: Pizza 5 €, Cocktailabend mit Alkohol 7 €, Cocktailabend ohne Alkohol 5 €,
 *   each linked to its event in the week plan.
 *
 * Only fills prices that are still 0 and only creates offers that don't exist yet, so prices an
 * admin already set in the app stay as they are.
 */

const PRICES = [
  // [offer title, price in cents, event title to link a new offer to]
  ["O-Phasen-Beitrag", 500, null],
  ["Bouldern", 1000, "Bouldern"],
  ["Pizza", 500, "Pizza"],
  ["Cocktailabend mit Alkohol", 700, "Cocktailabend"],
  ["Cocktailabend ohne Alkohol", 500, "Cocktailabend"],
];

/** Offers this migration created, removed again on the way down (if nobody bought one). */
const NEW_OFFERS = ["Pizza", "Cocktailabend mit Alkohol", "Cocktailabend ohne Alkohol"];

const findOne = (app, collection, filter, params) => {
  try {
    return app.findFirstRecordByFilter(collection, filter, params);
  } catch {
    return null;
  }
};

migrate(
  (app) => {
    const offers = app.findCollectionByNameOrId("ticket_offers");
    for (const [title, cents, eventTitle] of PRICES) {
      const existing = findOne(app, "ticket_offers", "title = {:title}", { title });
      if (existing) {
        if (existing.getInt("priceCents") === 0) {
          existing.set("priceCents", cents);
          app.save(existing);
        }
        continue;
      }
      const record = new Record(offers);
      record.set("title", title);
      record.set("priceCents", cents);
      const event = eventTitle && findOne(app, "events", "title = {:title}", { title: eventTitle });
      if (event) record.set("event", event.id);
      app.save(record);
    }
  },
  (app) => {
    for (const title of NEW_OFFERS) {
      const offer = findOne(app, "ticket_offers", "title = {:title}", { title });
      if (!offer) continue;
      const sold = findOne(app, "tickets", "offer = {:offer}", { offer: offer.id });
      if (!sold) app.delete(offer);
    }
  },
);
