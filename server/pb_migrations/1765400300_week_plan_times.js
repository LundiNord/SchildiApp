/// <reference path="../pb_data/types.d.ts" />

/**
 * Adds times, places and map links from studierlangsam.de to the seeded week plan.
 * Events are matched by day and title; only empty fields are filled, so changes tutors
 * made in the app stay as they are.
 */

const MATHEBAU = { location: "Mathebau", mapUrl: "https://www.openstreetmap.org/way/42321004" };
const FORUM = { location: "Forum", mapUrl: "https://www.openstreetmap.org/way/260318329" };

const DETAILS = [
  [0, "Begrüßung", { start: "09:00", end: "12:00" }],
  [0, "Pizza", { start: "12:30", end: "15:30", location: "Schloss", mapUrl: "https://www.openstreetmap.org/way/106732847" }],
  [0, "Campusführung", Object.assign({ start: "15:30", end: "17:00" }, FORUM)],
  [0, "Spiele im Park", { start: "17:00", end: "19:00", location: "Fasanengarten", mapUrl: "https://www.openstreetmap.org/node/3809126162" }],
  [0, "O-Essen", { start: "19:00", location: "Infobau", mapUrl: "https://www.openstreetmap.org/way/155674961" }],
  [1, "Frühstück", Object.assign({ start: "09:00", end: "11:00" }, MATHEBAU)],
  [1, "Stadtführung", Object.assign({ start: "11:00", end: "12:30" }, MATHEBAU)],
  [1, "FBI", { location: "KIT (Orte siehe Fachschafts-Wochenplan)", mapUrl: "https://www.openstreetmap.org/relation/3350207" }],
  [1, "Bouldern", Object.assign({ start: "16:00", end: "18:00" }, FORUM)],
  [1, "Abendessen", Object.assign({ start: "18:00", end: "20:00" }, MATHEBAU)],
  [1, "Filmabend", Object.assign({ start: "20:00", notes: "In den Gruppenräumen" }, MATHEBAU)],
  [2, "Brunch", Object.assign({ start: "10:00", end: "13:00" }, MATHEBAU)],
  [2, "O-Lympia", { location: "Freilufthalle", mapUrl: "https://www.openstreetmap.org/way/771874346" }],
  [2, "Kneipentour", { location: "Berliner Platz", mapUrl: "https://www.openstreetmap.org/relation/6046598", notes: "Essen beim ersten Stopp" }],
  [3, "Frühstück", Object.assign({ start: "09:00", end: "11:00", notes: "Mitbringfrühstück" }, MATHEBAU)],
  [3, "O-Rallye", Object.assign({ start: "11:00", end: "17:00" }, MATHEBAU)],
  [3, "Abendessen in Restaurants", { start: "18:00", end: "20:00", location: "VietAroma, Oxford Pub, Kap oder L'Osteria" }],
  [3, "Spieleabend", Object.assign({ start: "20:00" }, MATHEBAU)],
  [4, "Frühstück", Object.assign({ start: "09:00", end: "11:30" }, MATHEBAU)],
  [4, "Wochenrückblick und Scotland Yard", { start: "11:30", end: "16:30", location: "Gerthsen-Hörsaal", mapUrl: "https://www.openstreetmap.org/way/1134006199" }],
  [4, "Cocktailabend", { start: "20:00", location: "HaDiKo K1-Bar", mapUrl: "https://www.openstreetmap.org/node/9945476536" }],
  [5, "Frauenbrunch", Object.assign({ start: "10:00", end: "13:00" }, MATHEBAU)],
  [5, "Treffen Mathe / Lehramt", Object.assign({ start: "13:00", end: "15:00" }, MATHEBAU)],
];

migrate(
  (app) => {
    for (const [day, title, fields] of DETAILS) {
      const records = app.findRecordsByFilter("events", "day = {:day} && title = {:title}", "", 0, 0, { day, title });
      for (const record of records) {
        let changed = false;
        for (const [key, value] of Object.entries(fields)) {
          if (record.getString(key)) continue;
          record.set(key, value);
          changed = true;
        }
        if (changed) app.save(record);
      }
    }
  },
  () => {
    // Nothing to undo: the filled-in fields may have been edited since.
  },
);
