/**
 * FAQ and help contacts for Erstis, summarised from studierlangsam.de.
 * Tutors should check and adjust these each year.
 */

import type { Lang } from '@/i18n';

export type FaqItem = { q: string; a: string };

const FAQ_DE: FaqItem[] = [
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

const CONTACTS_DE: Contact[] = [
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

const FAQ_EN: FaqItem[] = [
  {
    q: 'Do I have to register?',
    a: 'No. Just come along. Every part of the programme is optional.',
  },
  {
    q: 'When and where does it start?',
    a: 'On Monday with the welcome, then you continue with us. The schedule is in the weekly plan, changes are posted under News and on Discord.',
  },
  {
    q: 'Can I take part online?',
    a: 'We recommend coming to Karlsruhe, because the O-Phase is all about meeting people. You can ask questions on Discord at any time, though.',
  },
  {
    q: 'Do I have to drink alcohol?',
    a: 'No, not at any event. Lots of people don\'t drink, and that is completely normal.',
  },
  {
    q: 'Why get to know people already?',
    a: 'Study groups help enormously, especially with the maths lectures at the start. Many people found their group during the O-Phase.',
  },
  {
    q: 'Is studying hard?',
    a: 'Yes, the exams are much harder than at school. You get used to it, though, so don\'t put too much pressure on yourself.',
  },
  {
    q: 'Does Studier Langsam carry on after the O-Phase?',
    a: 'Yes, for example with regular games nights. And maybe one day you will be a tutor yourself.',
  },
  {
    q: 'What is an "Ersti"?',
    a: 'You! That is what we call first-semester students.',
  },
];

// Names of German institutions stay as they are, so they can be found
const CONTACTS_EN: Contact[] = [
  { ...CONTACTS_DE[0], name: 'Studier Langsam tutors', description: 'Questions about the O-Phase and everything around it' },
  { ...CONTACTS_DE[1], description: 'Student council for maths and computer science: help with your studies' },
  { ...CONTACTS_DE[2], description: 'Overall schedule and organisation of the O-Phase' },
  { ...CONTACTS_DE[3], description: 'Students listening to students, at night' },
  { ...CONTACTS_DE[4], description: 'Counselling service of the Studierendenwerk Karlsruhe' },
  { ...CONTACTS_DE[5], description: 'Advice services of the student union (AStA) at KIT' },
];

export const FAQ: Record<Lang, FaqItem[]> = { de: FAQ_DE, en: FAQ_EN };
export const CONTACTS: Record<Lang, Contact[]> = { de: CONTACTS_DE, en: CONTACTS_EN };
