/// <reference path="../pb_data/types.d.ts" />

/**
 * Starting content, which tutors and admins edit in the app afterwards:
 * - the week plan from studierlangsam.de, with times, places and map links
 * - ticket offers with their prices (cash or card, see the ticket screens)
 * - a pinned welcome announcement
 */

const MATHEBAU = { location: "Mathebau", mapUrl: "https://www.openstreetmap.org/way/42321004" };
const FORUM = { location: "Forum", mapUrl: "https://www.openstreetmap.org/way/260318329" };

// [day (0 = Monday), title, fields]
const EVENTS = [
  [0, "Begrüßung", { start: "09:00", end: "12:00", location: "Audimax (Bachelor) / Hörsaal am Fasanengarten (Master)", mapUrl: "https://www.openstreetmap.org/way/167867872" }],
  [0, "Pizza", { start: "12:30", end: "15:30", location: "Schloss", mapUrl: "https://www.openstreetmap.org/way/106732847" }],
  [0, "Campusführung", { ...FORUM, start: "15:30", end: "17:00" }],
  [0, "Spiele im Park", { start: "17:00", end: "19:00", location: "Fasanengarten", mapUrl: "https://www.openstreetmap.org/node/3809126162" }],
  [0, "O-Essen", { start: "19:00", location: "Infobau", mapUrl: "https://www.openstreetmap.org/way/155674961", notes: "Open End" }],
  [1, "Frühstück", { ...MATHEBAU, start: "09:00", end: "11:00" }],
  [1, "Stadtführung", { ...MATHEBAU, start: "11:00", end: "12:30" }],
  [1, "FBI", { start: "14:00", end: "16:00", location: "KIT (Orte siehe Fachschafts-Wochenplan)", mapUrl: "https://www.openstreetmap.org/relation/3350207", notes: "Profis erklären das Studium" }],
  [1, "Bouldern", { ...FORUM, start: "16:00", end: "18:00" }],
  [1, "Abendessen", { ...MATHEBAU, start: "18:00", end: "20:00", notes: "Schildi kocht" }],
  [1, "Filmabend", { ...MATHEBAU, start: "20:00", notes: "In den Gruppenräumen" }],
  [2, "Brunch", { ...MATHEBAU, start: "10:00", end: "13:00" }],
  [2, "O-Lympia", { start: "13:00", end: "17:00", location: "Freilufthalle", mapUrl: "https://www.openstreetmap.org/way/771874346", notes: "Fragerunden und Treffen mit der Fakultät" }],
  [2, "Kneipentour", { start: "18:00", location: "Berliner Platz", mapUrl: "https://www.openstreetmap.org/relation/6046598", notes: "Essen beim ersten Stopp" }],
  [3, "Frühstück", { ...MATHEBAU, start: "09:00", end: "11:00", notes: "Mitbringfrühstück" }],
  [3, "O-Rallye", { ...MATHEBAU, start: "11:00", end: "17:00" }],
  [3, "Abendessen in Restaurants", { start: "18:00", end: "20:00", location: "VietAroma, Oxford Pub, Kap oder L'Osteria" }],
  [3, "Spieleabend", { ...MATHEBAU, start: "20:00" }],
  [4, "Frühstück", { ...MATHEBAU, start: "09:00", end: "11:30" }],
  [4, "Wochenrückblick und Scotland Yard", { start: "11:30", end: "16:30", location: "Gerthsen-Hörsaal", mapUrl: "https://www.openstreetmap.org/way/1134006199" }],
  [4, "Cocktailabend", { start: "20:00", location: "HaDiKo K1-Bar", mapUrl: "https://www.openstreetmap.org/node/9945476536" }],
  [5, "Frauenbrunch", { ...MATHEBAU, start: "10:00", end: "13:00" }],
  [5, "Treffen Mathe / Lehramt", { ...MATHEBAU, start: "13:00", end: "15:00" }],
];

// [offer title, price in cents, title of the event it belongs to]
const OFFERS = [
  ["O-Phasen-Beitrag", 500, null],
  ["Bouldern", 1000, "Bouldern"],
  ["Pizza", 500, "Pizza"],
  ["Cocktailabend mit Alkohol", 700, "Cocktailabend"],
  ["Cocktailabend ohne Alkohol", 500, "Cocktailabend"],
];

migrate(
  (app) => {
    const events = app.findCollectionByNameOrId("events");
    const eventIds = {};
    EVENTS.forEach(([day, title, fields], i) => {
      const record = new Record(events);
      record.set("day", day);
      record.set("title", title);
      record.set("sort", i);
      for (const [key, value] of Object.entries(fields)) record.set(key, value);
      app.save(record);
      eventIds[title] = record.id;
    });

    const offers = app.findCollectionByNameOrId("ticket_offers");
    for (const [title, cents, eventTitle] of OFFERS) {
      const record = new Record(offers);
      record.set("title", title);
      record.set("priceCents", cents);
      if (eventTitle) record.set("event", eventIds[eventTitle]);
      app.save(record);
    }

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
      app.truncateCollection(app.findCollectionByNameOrId(name));
    }
  },
);
