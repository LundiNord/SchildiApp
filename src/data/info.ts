/**
 * FAQ and help contacts for Erstis, summarised from studierlangsam.de.
 * Tutors should check and adjust these each year.
 */

export const FAQ: { q: string; a: string }[] = [
  {
    q: 'Muss ich mich anmelden?',
    a: 'Nein. Komm einfach vorbei. Alle Programmpunkte sind freiwillig.',
  },
  {
    q: 'Wann und wo geht es los?',
    a: 'Am Montag mit der Begrüßung, danach geht es mit uns weiter. Den Ablauf findest du im Wochenplan, Änderungen unter Neuigkeiten und im Discord.',
  },
  {
    q: 'Kann ich auch online teilnehmen?',
    a: 'Wir empfehlen, nach Karlsruhe zu kommen, denn die O-Phase lebt vom Kennenlernen. Fragen kannst du aber jederzeit im Discord stellen.',
  },
  {
    q: 'Muss ich Alkohol trinken?',
    a: 'Nein, bei keinem Programmpunkt. Viele trinken nichts, und das ist völlig normal.',
  },
  {
    q: 'Warum jetzt schon Leute kennenlernen?',
    a: 'Lerngruppen helfen enorm, gerade bei den Mathe-Vorlesungen am Anfang. Viele haben ihre Gruppe in der O-Phase gefunden.',
  },
  {
    q: 'Ist das Studium schwer?',
    a: 'Ja, die Klausuren sind deutlich anspruchsvoller als in der Schule. Man gewöhnt sich aber daran, also mach dir nicht zu viel Druck.',
  },
  {
    q: 'Gibt es Studier Langsam auch nach der O-Phase?',
    a: 'Ja, zum Beispiel mit regelmäßigen Spieleabenden. Und vielleicht wirst du ja selbst mal Tutor:in.',
  },
  {
    q: 'Was ist ein Ersti?',
    a: 'Du! So nennen wir Studierende im ersten Semester.',
  },
];

export type Contact = { name: string; description: string; url: string; label: string };

export const CONTACTS: Contact[] = [
  {
    name: 'Studier Langsam Tutor:innen',
    description: 'Fragen zur O-Phase und allem drumherum',
    url: 'mailto:tutoren@studierlangsam.de',
    label: 'tutoren@studierlangsam.de',
  },
  {
    name: 'Fachschaft Mathematik/Informatik',
    description: 'Ansprechpartner rund ums Studium',
    url: 'https://www.fsmi.org/kontakt/',
    label: 'fsmi.org/kontakt',
  },
  {
    name: 'O-Phase der Fachschaft',
    description: 'Gesamtplan und Organisation',
    url: 'mailto:kontakt@o-phase.com',
    label: 'kontakt@o-phase.com',
  },
  {
    name: 'Nightline Karlsruhe',
    description: 'Zuhören von Studierenden für Studierende, nachts',
    url: 'https://www.nightline-karlsruhe.de/',
    label: 'nightline-karlsruhe.de',
  },
  {
    name: 'Psychotherapeutische Beratungsstelle (PBS)',
    description: 'Beratung des Studierendenwerks Karlsruhe',
    url: 'https://www.sw-ka.de/de/beratung/psychologisch/psychotherapeutische_beratungsstelle_karlsruhe/',
    label: 'sw-ka.de',
  },
  {
    name: 'AStA-Beratung',
    description: 'Beratungsangebote des AStA am KIT',
    url: 'https://www.asta-kit.de/de/angebote/beratung',
    label: 'asta-kit.de',
  },
];
