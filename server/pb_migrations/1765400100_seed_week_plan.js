/// <reference path="../pb_data/types.d.ts" />

/**
 * Starting data: the public week plan from studierlangsam.de, two ticket offers and a welcome
 * announcement. Tutors edit everything in the app afterwards.
 */

const EVENTS = [
  [0, "Begrüßung", { location: "Audimax (Bachelor) / Hörsaal am Fasanengarten (Master)", mapUrl: "https://www.openstreetmap.org/way/167867872" }],
  [0, "Pizza"],
  [0, "Campusführung"],
  [0, "Spiele im Park"],
  [0, "O-Essen", { notes: "Open End" }],
  [1, "Frühstück"],
  [1, "Stadtführung"],
  [1, "FBI", { start: "14:00", end: "16:00", notes: "Profis erklären das Studium" }],
  [1, "Bouldern"],
  [1, "Abendessen", { notes: "Schildi kocht" }],
  [1, "Filmabend"],
  [2, "Brunch"],
  [2, "O-Lympia", { start: "13:00", end: "17:00", notes: "Fragerunden und Treffen mit der Fakultät" }],
  [2, "Kneipentour", { start: "18:00" }],
  [3, "Frühstück"],
  [3, "O-Rallye"],
  [3, "Abendessen in Restaurants"],
  [3, "Spieleabend"],
  [4, "Frühstück"],
  [4, "Wochenrückblick und Scotland Yard"],
  [4, "Cocktailabend"],
  [5, "Frauenbrunch"],
  [5, "Treffen Mathe / Lehramt"],
];

migrate(
  (app) => {
    const events = app.findCollectionByNameOrId("events");
    let bouldern = null;
    EVENTS.forEach(([day, title, extra], i) => {
      const record = new Record(events);
      record.set("day", day);
      record.set("title", title);
      record.set("sort", i);
      for (const [key, value] of Object.entries(extra || {})) record.set(key, value);
      app.save(record);
      if (title === "Bouldern") bouldern = record.id;
    });

    const offers = app.findCollectionByNameOrId("ticket_offers");
    const fee = new Record(offers);
    fee.set("title", "O-Phasen-Beitrag");
    fee.set("priceCents", 0);
    app.save(fee);
    const boulder = new Record(offers);
    boulder.set("title", "Bouldern");
    boulder.set("priceCents", 0);
    boulder.set("event", bouldern);
    app.save(boulder);

    const announcements = app.findCollectionByNameOrId("announcements");
    const welcome = new Record(announcements);
    welcome.set(
      "text",
      "Willkommen zur O-Phase! Wir treffen uns am Montag nach der Begrüßung. Änderungen am Plan stehen hier und im Discord.",
    );
    welcome.set("pinned", true);
    app.save(welcome);
  },
  (app) => {
    for (const name of ["announcements", "ticket_offers", "events"]) {
      const collection = app.findCollectionByNameOrId(name);
      app.truncateCollection(collection);
    }
  },
);
