import type { OEvent, OPhaseState, Task, Tutor } from './types';

/**
 * Starting data based on the public week plan at studierlangsam.de.
 * Times are only filled in where the website gives them; tutors edit the rest in the app.
 */

const tutorNames = [
  'Anh',
  'Toni',
  'Cián',
  'Corinne',
  'Dasha',
  'Florian',
  'Jama',
  'Jan-Arne',
  'Jens',
  'Jonatan',
  'Linda',
  'Malte',
  'Yannick',
];

const tutors: Tutor[] = tutorNames.map((name, i) => ({ id: `t${i + 1}`, name }));

type SeedEvent = Omit<OEvent, 'id' | 'leadIds'>;

const MATHEBAU = { location: 'Mathebau', mapUrl: 'https://www.openstreetmap.org/way/42321004' };
const FORUM = { location: 'Forum', mapUrl: 'https://www.openstreetmap.org/way/260318329' };

const seedEvents: SeedEvent[] = [
  // Montag
  {
    day: 0,
    start: '09:00',
    end: '12:00',
    title: 'Begrüßung',
    location: 'Audimax (Bachelor) / Hörsaal am Fasanengarten (Master)',
    mapUrl: 'https://www.openstreetmap.org/way/167867872',
  },
  { day: 0, start: '12:30', end: '15:30', title: 'Pizza', location: 'Schloss', mapUrl: 'https://www.openstreetmap.org/way/106732847' },
  { day: 0, start: '15:30', end: '17:00', title: 'Campusführung', ...FORUM },
  {
    day: 0,
    start: '17:00',
    end: '19:00',
    title: 'Spiele im Park',
    location: 'Fasanengarten',
    mapUrl: 'https://www.openstreetmap.org/node/3809126162',
  },
  {
    day: 0,
    start: '19:00',
    title: 'O-Essen',
    location: 'Infobau',
    mapUrl: 'https://www.openstreetmap.org/way/155674961',
    notes: 'Open End',
  },
  // Dienstag
  { day: 1, start: '09:00', end: '11:00', title: 'Frühstück', ...MATHEBAU },
  { day: 1, start: '11:00', end: '12:30', title: 'Stadtführung', ...MATHEBAU },
  {
    day: 1,
    start: '14:00',
    end: '16:00',
    title: 'FBI',
    location: 'KIT (Orte siehe Fachschafts-Wochenplan)',
    mapUrl: 'https://www.openstreetmap.org/relation/3350207',
    notes: 'Profis erklären das Studium',
  },
  { day: 1, start: '16:00', end: '18:00', title: 'Bouldern', ...FORUM },
  { day: 1, start: '18:00', end: '20:00', title: 'Abendessen', ...MATHEBAU, notes: 'Schildi kocht' },
  { day: 1, start: '20:00', title: 'Filmabend', ...MATHEBAU, notes: 'In den Gruppenräumen' },
  // Mittwoch
  { day: 2, start: '10:00', end: '13:00', title: 'Brunch', ...MATHEBAU },
  {
    day: 2,
    start: '13:00',
    end: '17:00',
    title: 'O-Lympia',
    location: 'Freilufthalle',
    mapUrl: 'https://www.openstreetmap.org/way/771874346',
    notes:
      'Fragerunden und Treffen mit der Fakultät. Master um 14:30: Meet-the-Chairs (Info, InformatiKOM 1) bzw. Faculty Meet-and-Greet (Mathe, Mathebau)',
  },
  {
    day: 2,
    start: '18:00',
    title: 'Kneipentour',
    location: 'Berliner Platz',
    mapUrl: 'https://www.openstreetmap.org/relation/6046598',
    notes: 'Essen beim ersten Stopp',
  },
  // Donnerstag
  { day: 3, start: '09:00', end: '11:00', title: 'Frühstück', ...MATHEBAU, notes: 'Mitbringfrühstück' },
  { day: 3, start: '11:00', end: '17:00', title: 'O-Rallye', ...MATHEBAU },
  {
    day: 3,
    start: '18:00',
    end: '20:00',
    title: 'Abendessen in Restaurants',
    location: "VietAroma, Oxford Pub, Kap oder L'Osteria",
  },
  { day: 3, start: '20:00', title: 'Spieleabend', ...MATHEBAU },
  // Freitag
  { day: 4, start: '09:00', end: '11:30', title: 'Frühstück', ...MATHEBAU },
  {
    day: 4,
    start: '11:30',
    end: '16:30',
    title: 'Wochenrückblick und Scotland Yard',
    location: 'Gerthsen-Hörsaal',
    mapUrl: 'https://www.openstreetmap.org/way/1134006199',
  },
  {
    day: 4,
    start: '20:00',
    title: 'Cocktailabend',
    location: 'HaDiKo K1-Bar',
    mapUrl: 'https://www.openstreetmap.org/node/9945476536',
  },
  // Samstag
  { day: 5, start: '10:00', end: '13:00', title: 'Frauenbrunch', ...MATHEBAU },
  { day: 5, start: '13:00', end: '15:00', title: 'Treffen Mathe / Lehramt', ...MATHEBAU },
];

const events: OEvent[] = seedEvents.map(({ day, start, end, title, location, mapUrl, notes }, i) => ({
  id: `e${i + 1}`,
  day,
  start,
  end,
  title,
  location,
  mapUrl,
  notes,
  leadIds: [],
}));

const byTitle = (title: string) => events.find((e) => e.title === title)?.id;

const tasks: Task[] = [
  { title: 'Pizza bestellen', eventId: byTitle('Pizza') },
  { title: 'Einkaufsliste fürs Abendessen schreiben', eventId: byTitle('Abendessen') },
  { title: 'Bouldern: Halle reservieren', eventId: byTitle('Bouldern') },
  { title: 'Film auswählen und Raum klären', eventId: byTitle('Filmabend') },
  { title: 'Kneipentour-Route festlegen', eventId: byTitle('Kneipentour') },
  { title: 'O-Rallye-Stationen vorbereiten', eventId: byTitle('O-Rallye') },
  { title: 'Wochenplan im Discord posten' },
].map((t, i) => ({ ...t, id: `k${i + 1}`, assigneeIds: [], done: false, createdAt: 0 }));

export const seedState: OPhaseState = {
  version: 1,
  tutors,
  events,
  tasks,
  ticketOffers: [
    { id: 'o1', title: 'O-Phasen-Beitrag', priceCents: 0, createdAt: 0 },
    { id: 'o2', title: 'Bouldern', priceCents: 0, eventId: byTitle('Bouldern'), createdAt: 0 },
  ],
  tickets: [],
  messages: [],
  erstis: [],
  announcements: [
    {
      id: 'a1',
      text: 'Willkommen zur O-Phase! Wir treffen uns am Montag nach der Begrüßung. Änderungen am Plan stehen hier und im Discord.',
      createdAt: 0,
      pinned: true,
    },
  ],
};
