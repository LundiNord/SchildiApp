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

const seedEvents: SeedEvent[] = [
  // Montag
  {
    day: 0,
    title: 'Begrüßung',
    location: 'Audimax (Bachelor) / Hörsaal am Fasanengarten (Master)',
    mapUrl: 'https://www.openstreetmap.org/way/167867872',
  },
  { day: 0, title: 'Pizza' },
  { day: 0, title: 'Campusführung' },
  { day: 0, title: 'Spiele im Park' },
  { day: 0, title: 'O-Essen', notes: 'Open End' },
  // Dienstag
  { day: 1, title: 'Frühstück' },
  { day: 1, title: 'Stadtführung' },
  { day: 1, start: '14:00', end: '16:00', title: 'FBI', notes: 'Profis erklären das Studium' },
  { day: 1, title: 'Bouldern' },
  { day: 1, title: 'Abendessen', notes: 'Schildi kocht' },
  { day: 1, title: 'Filmabend' },
  // Mittwoch
  { day: 2, title: 'Brunch' },
  { day: 2, start: '13:00', end: '17:00', title: 'O-Lympia', notes: 'Fragerunden und Treffen mit der Fakultät' },
  { day: 2, start: '18:00', title: 'Kneipentour' },
  // Donnerstag
  { day: 3, title: 'Frühstück' },
  { day: 3, title: 'O-Rallye' },
  { day: 3, title: 'Abendessen in Restaurants' },
  { day: 3, title: 'Spieleabend' },
  // Freitag
  { day: 4, title: 'Frühstück' },
  { day: 4, title: 'Wochenrückblick und Scotland Yard' },
  { day: 4, title: 'Cocktailabend' },
  // Samstag
  { day: 5, title: 'Frauenbrunch' },
  { day: 5, title: 'Treffen Mathe / Lehramt' },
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
