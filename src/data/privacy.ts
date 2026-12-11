/**
 * Datenschutzerklärung der SchildiApp.
 *
 * VORLAGE, KEINE RECHTSBERATUNG. Vor Veröffentlichung:
 * - alle Platzhalter in [eckigen Klammern] in PRIVACY_CONTACT ausfüllen,
 * - prüfen, ob die Beschreibung zum tatsächlichen Betrieb passt (Server, Löschfristen),
 * - im Zweifel von der Fachschaft / dem Datenschutz der Hochschule gegenlesen lassen.
 */

export const PRIVACY_CONTACT = {
  /** Verantwortliche Person oder Gruppe */
  controller: '[Name der verantwortlichen Person bzw. Gruppe]',
  address: '[Postanschrift]',
  email: '[E-Mail-Adresse für Datenschutzanfragen]',
  /** Adresse des PocketBase-Servers */
  serverDomain: '[Domain des Servers, z. B. api.example.org]',
  /** Bis wann Daten nach der O-Phase gelöscht werden */
  deletionDeadline: '[z. B. spätestens vier Wochen nach Ende der O-Phase]',
  lastUpdated: '[Datum]',
};

export type PrivacySection = { title: string; paragraphs: string[] };

const c = PRIVACY_CONTACT;

export const PRIVACY_SECTIONS: PrivacySection[] = [
  {
    title: '1. Verantwortlich',
    paragraphs: [
      `Verantwortlich für die Verarbeitung personenbezogener Daten in dieser App ist: ${c.controller}, ${c.address}, E-Mail: ${c.email}.`,
      'Die App wird ehrenamtlich von der Tutor:innen-Gruppe „Studier Langsam“ für die O-Phase betrieben. Sie ist kein Angebot des KIT.',
    ],
  },
  {
    title: '2. Grundsatz',
    paragraphs: [
      'Wir speichern nur, was für die Organisation der O-Phase nötig ist. Es gibt kein Tracking, keine Werbung, keine Analyse-Tools und keine Weitergabe an Dritte zu Werbezwecken.',
      'Die Nutzung von Wochenplan, Neuigkeiten und FAQ ist ohne Konto möglich.',
    ],
  },
  {
    title: '3. Aufruf der Web-App (GitHub Pages)',
    paragraphs: [
      'Die Web-Version wird über GitHub Pages bereitgestellt (GitHub, Inc., USA, ein Unternehmen von Microsoft). Beim Aufruf verarbeitet GitHub technisch notwendige Verbindungsdaten, insbesondere Ihre IP-Adresse, Datum und Uhrzeit sowie Informationen zu Browser und Betriebssystem, um die Seite auszuliefern und die Sicherheit zu gewährleisten.',
      'Rechtsgrundlage ist unser berechtigtes Interesse an einer zuverlässigen Bereitstellung (Art. 6 Abs. 1 lit. f DSGVO). Dabei können Daten in die USA übermittelt werden; GitHub ist nach dem EU-US Data Privacy Framework zertifiziert. Näheres in der Datenschutzerklärung von GitHub (docs.github.com, „GitHub General Privacy Statement“).',
      'Die Apps für Android und iOS werden nicht über GitHub Pages geladen.',
    ],
  },
  {
    title: '4. Speicherung auf Ihrem Gerät',
    paragraphs: [
      'Die App speichert im Speicher Ihres Geräts bzw. Browsers (Local Storage) nur Ihren Anmelde-Token und, für die Anzeige ungelesener Nachrichten, pro Chat den Zeitpunkt der zuletzt gelesenen Nachricht (keine Nachrichteninhalte). Beides bleibt auf Ihrem Gerät und wird beim Abmelden gelöscht. Alle anderen Daten liegen auf dem Server.',
      'Diese Speicherung ist für die gewünschte Funktion technisch erforderlich (§ 25 Abs. 2 Nr. 2 TDDDG). Cookies zu Tracking-Zwecken setzen wir nicht. Sie können die Daten jederzeit löschen, indem Sie sich abmelden oder die Website-Daten im Browser löschen.',
    ],
  },
  {
    title: '5. Konto',
    paragraphs: [
      'Für Tickets und Chat brauchen Sie ein Konto. Dafür speichern wir: Name (ein Vorname genügt), E-Mail-Adresse, Passwort (nur als sicherer Hash, nicht im Klartext) und Ihre Rolle (Ersti, Tutor:in oder Admin). Für die Registrierung ist ein Aktivierungscode nötig; er wird geprüft, aber nicht gespeichert.',
      'Ihr Name ist für Tutor:innen sichtbar und erscheint bei Ihren Chatnachrichten. Ihre E-Mail-Adresse sehen nur die Administrator:innen des Servers.',
      'Rechtsgrundlage ist die Bereitstellung der von Ihnen gewünschten Funktionen (Art. 6 Abs. 1 lit. b DSGVO). Sie können Ihr Konto in der App jederzeit selbst löschen. Admins der O-Phase können Konten ebenfalls löschen, etwa bei falschen oder doppelten Registrierungen.',
    ],
  },
  {
    title: '5a. Angaben für die Planung',
    paragraphs: [
      'Erstis fragen wir beim ersten Öffnen der App, ob sie an Programmpunkten mit Alkohol teilnehmen möchten, wie sie sich ernähren (alles, vegetarisch, vegan) und ob sie eine Notiz für die Planung haben. Wir nutzen das nur, um Essen, Getränke und Abende zu planen.',
      'Alle Angaben sind freiwillig: Bei jeder Frage können Sie „Keine Angabe“ wählen. Sehen können sie nur Sie selbst und die Admins der O-Phase, nicht die übrigen Tutor:innen oder andere Erstis. Sie können die Angaben jederzeit unter „Hilfe“ ändern; mit Ihrem Konto werden sie gelöscht.',
      'Rechtsgrundlage ist Ihre Einwilligung (Art. 6 Abs. 1 lit. a DSGVO). Soweit sich aus einer Angabe Rückschlüsse etwa auf religiöse Überzeugungen ziehen lassen, beruht die Verarbeitung auf Ihrer ausdrücklichen Einwilligung (Art. 9 Abs. 2 lit. a DSGVO). Sie können sie jederzeit widerrufen, indem Sie „Keine Angabe“ wählen oder Ihr Konto löschen. Bitte tragen Sie in die Notiz keine Gesundheitsdaten wie Allergien ein.',
    ],
  },
  {
    title: '6. Tickets und Zahlungen',
    paragraphs: [
      'Für kostenpflichtige Angebote (z. B. O-Phasen-Beitrag, Bouldern) wird bar bei den Tutor:innen bezahlt. Gespeichert werden: Name, Ticket-Angebot, Ticket-Code, ob bezahlt wurde, welche:r Tutor:in das Geld angenommen hat, Zeitpunkt der Zahlung und ob Sie eingelassen wurden. Bankdaten oder Zahlungsdaten werden nicht verarbeitet.',
      'Ihr QR-Code in der App enthält nur Ihre Konto-ID. Tutor:innen scannen ihn mit der Kamera ihres Geräts; dabei werden keine Bilder gespeichert.',
      'Tickets können Sie nur selbst sehen; Tutor:innen sehen alle Tickets, um Zahlungen und Einlass zu organisieren. Rechtsgrundlage: Art. 6 Abs. 1 lit. b DSGVO.',
      'Tutor:innen können Personen ohne Konto auch nur mit Namen eintragen.',
    ],
  },
  {
    title: '7. Chat und Ankündigungen',
    paragraphs: [
      'Chatnachrichten werden mit Ihrem Namen und Zeitpunkt gespeichert und sind für alle angemeldeten Personen sichtbar. Sie können eigene Nachrichten jederzeit löschen; Tutor:innen können Nachrichten zur Moderation löschen.',
      'Ankündigungen der Tutor:innen sind öffentlich und enthalten den Namen der postenden Person.',
      'Tutor:innen und Admins können im Chat Umfragen starten. Ihre Stimme wird mit Ihrem Konto gespeichert, damit Sie sie ändern oder zurückziehen können. Andere Personen, auch Tutor:innen und Admins, sehen nur die Gesamtzahlen. In sehr kleinen Gruppen lässt sich daraus aber erraten, wer wie abgestimmt hat.',
      'Bitte teilen Sie im Chat keine sensiblen Daten. Rechtsgrundlage: Art. 6 Abs. 1 lit. b DSGVO.',
    ],
  },
  {
    title: '8. Server',
    paragraphs: [
      `Konten, Tickets, Chat und Wochenplan liegen auf einem eigenen Server der Tutor:innen (${c.serverDomain}) mit der Software PocketBase. Es gibt keinen externen Cloud-Anbieter für diese Daten. Die Verbindung ist per HTTPS verschlüsselt.`,
      'Der Server protokolliert Anfragen (u. a. IP-Adresse, Zeitpunkt, aufgerufene Adresse) zur Abwehr von Missbrauch, z. B. für die Begrenzung von Anmeldeversuchen. Diese Protokolle werden nach wenigen Tagen automatisch gelöscht. Rechtsgrundlage: Art. 6 Abs. 1 lit. f DSGVO (Sicherheit des Dienstes).',
      'Vom Server werden regelmäßig Sicherungskopien erstellt; sie werden nach Ablauf der Löschfrist ebenfalls gelöscht.',
    ],
  },
  {
    title: '9. Kartenlinks',
    paragraphs: [
      'Einige Programmpunkte haben einen Link „Auf der Karte zeigen“ zu OpenStreetMap. Erst wenn Sie darauf tippen, wird die Seite der OpenStreetMap Foundation aufgerufen; dort gilt deren Datenschutzerklärung.',
    ],
  },
  {
    title: '10. Speicherdauer',
    paragraphs: [
      `Tickets, Chatnachrichten, Umfragen, Angaben für die Planung und Ersti-Konten löschen wir nach der O-Phase, ${c.deletionDeadline}. Konten von Tutor:innen bleiben bestehen, solange sie in der Gruppe aktiv sind. Den Wochenplan ohne Personenbezug behalten wir als Vorlage für das nächste Jahr.`,
    ],
  },
  {
    title: '11. Ihre Rechte',
    paragraphs: [
      'Sie haben das Recht auf Auskunft (Art. 15 DSGVO), Berichtigung (Art. 16), Löschung (Art. 17), Einschränkung der Verarbeitung (Art. 18), Datenübertragbarkeit (Art. 20) und Widerspruch gegen Verarbeitungen auf Grundlage berechtigter Interessen (Art. 21).',
      `Wenden Sie sich dafür an ${c.email}. Ihr Konto können Sie auch direkt in der App löschen.`,
      'Sie können sich außerdem bei einer Datenschutz-Aufsichtsbehörde beschweren, zum Beispiel beim Landesbeauftragten für den Datenschutz und die Informationsfreiheit Baden-Württemberg (baden-wuerttemberg.datenschutz.de).',
    ],
  },
  {
    title: '12. Änderungen',
    paragraphs: [`Stand: ${c.lastUpdated}. Wir passen diese Erklärung an, wenn sich die App ändert.`],
  },
];
