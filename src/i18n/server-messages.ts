/**
 * Every message the server hooks (server/pb_hooks) send, in German. The app shows them in its own
 * language; a test checks that this list matches the hooks.
 */
export const SERVER_MESSAGES = [
  'Bitte melde dich an.',
  'Diese Person gibt es nicht.',
  'Du musst selbst Mitglied sein.',
  'Eine Direktnachricht hat genau zwei Personen.',
  'Diese Direktnachricht gibt es schon.',
  'Deinen Chat mit der Vertrauensperson gibt es schon.',
  'Den Chat mit der Vertrauensperson gibt es nur für Erstis.',
  'Chats mit der Vertrauensperson werden nicht mit Matrix verbunden.',
  'Scanne erst den QR-Code dieser Person, oder schreib Tutor:innen und Leuten aus deinen Chats.',
  'Art und Ersteller:in einer Gruppe bleiben gleich.',
  'Nur wer die Gruppe erstellt hat, kann sie bearbeiten.',
  'Scanne erst den QR-Code dieser Person, um sie hinzuzufügen.',
  'Diesen Chat gibt es nicht.',
  'Hier schreiben nur Tutor:innen.',
  'Du bist nicht in diesem Chat.',
  'Eine Umfrage braucht 2 bis 6 Antworten mit höchstens 100 Zeichen.',
  'Die Frage fehlt.',
  'An einer Umfrage lässt sich nur noch ändern, ob sie geschlossen ist.',
  'Diese Umfrage gibt es nicht.',
  'Eine Umfrage gehört entweder zu einem Chat oder zu einer Neuigkeit.',
  'Diese Neuigkeit gibt es nicht.',
  'Diese Umfrage ist schon geschlossen.',
  'Diese Antwort gibt es nicht.',
  'Der Aktivierungscode stimmt nicht.',
  'Zu viele falsche Aktivierungscodes. Bitte warte 15 Minuten.',
  'Nur für Admins.',
  'Zu viele falsche Anmeldeversuche. Bitte warte 15 Minuten.',
  'Dieser Push-Dienst wird nicht unterstützt.',
  'Für dieses Angebot gibt es bezahlte Tickets. Es bleibt für die Abrechnung erhalten.',
  'Dieses Angebot ist ausverkauft.',
  'Direktnachrichten werden nicht mit Matrix verbunden.',
  'Diese Nachricht gibt es nicht.',
  'Standort teilen geht höchstens 3 Stunden am Stück.',
] as const;

export type ServerMessage = (typeof SERVER_MESSAGES)[number];
