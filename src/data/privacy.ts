/**
 * Datenschutzerklärung der SchildiApp.
 *
 * VORLAGE, KEINE RECHTSBERATUNG. Vor Veröffentlichung:
 * - alle Platzhalter in [eckigen Klammern] in PRIVACY_CONTACT ausfüllen,
 * - prüfen, ob die Beschreibung zum tatsächlichen Betrieb passt (Server, Löschfristen),
 * - im Zweifel von der Fachschaft / dem Datenschutz der Hochschule gegenlesen lassen.
 */

import { UMAMI_HOST } from '@/analytics/umami';
import type { Lang } from '@/i18n';

import { PRIVACY_EMAIL } from './email';

const PRIVACY_CONTACT = {
  /** Kontakt der Verantwortlichen für alles rund um den Datenschutz */
  email: PRIVACY_EMAIL,
  /** Adresse der Web-App (GitHub Pages mit eigener Domain) */
  webDomain: 'schildi.nyxnord.de',
  /** Adresse des PocketBase-Servers */
  serverDomain: 'server.schildi.nyxnord.de',
  /** Nach wie vielen Monaten die anonymen Umami-Statistiken gelöscht werden (nur relevant, wenn Umami an ist) */
  analyticsRetentionMonths: 12,
  /** Bis wann Daten nach der O-Phase gelöscht werden, in beiden Sprachen */
  deletionDeadline: {
    de: '[z. B. spätestens vier Wochen nach Ende der O-Phase]',
    en: '[e.g. at the latest four weeks after the O-Phase ends]',
  },
  /** Stand der Erklärung (JJJJ-MM-TT); bei jeder Änderung anpassen */
  lastUpdated: '2026-12-12',
};

/** The "last updated" date written out in the reader's language, e.g. "12. Dezember 2026". */
function lastUpdated(lang: Lang) {
  const [year, month, day] = PRIVACY_CONTACT.lastUpdated.split('-').map(Number);
  return new Date(year, month - 1, day).toLocaleDateString(lang === 'de' ? 'de-DE' : 'en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

/** A link under a section, e.g. to a provider's own privacy notice */
export type PrivacyLink = { label: string; url: string };

export type PrivacySection = { title: string; paragraphs: string[]; links?: PrivacyLink[] };

const mail = (): PrivacyLink => ({ label: PRIVACY_CONTACT.email, url: `mailto:${PRIVACY_CONTACT.email}` });

const c = PRIVACY_CONTACT;

/** Only with analytics on (UMAMI_HOST is set at build time, and only for the web build) */
const ifAnalytics = <T>(items: T[]): T[] => (UMAMI_HOST ? items : []);

const PRIVACY_DE: PrivacySection[] = [
  {
    title: '1. Verantwortlich',
    paragraphs: [
      `Die Verantwortlichen für die Verarbeitung personenbezogener Daten in dieser App erreichen Sie per E-Mail an ${c.email}.`,
      'Die App wird ehrenamtlich von der Tutor:innen-Gruppe „Studier Langsam“ für die O-Phase betrieben. Sie ist kein Angebot des KIT.',
    ],
    links: [mail()],
  },
  {
    title: '2. Grundsatz',
    paragraphs: [
      UMAMI_HOST
        ? 'Wir speichern nur, was für die Organisation der O-Phase nötig ist. Es gibt kein Tracking über Websites hinweg, keine Werbung, keine Cookies zur Analyse und keine Weitergabe an Dritte zu Werbezwecken. Die App zählt Aufrufe anonym mit einem eigenen Analyse-Server (siehe 3a).'
        : 'Wir speichern nur, was für die Organisation der O-Phase nötig ist. Es gibt kein Tracking, keine Werbung, keine Analyse-Tools und keine Weitergabe an Dritte zu Werbezwecken.',
      'Die Nutzung von Wochenplan, Neuigkeiten und FAQ ist ohne Konto möglich.',
    ],
  },
  {
    title: '3. Aufruf der Web-App (GitHub Pages)',
    paragraphs: [
      `Die Web-Version unter ${c.webDomain} wird über GitHub Pages bereitgestellt (GitHub, Inc., USA, ein Unternehmen von Microsoft). Beim Aufruf verarbeitet GitHub technisch notwendige Verbindungsdaten, insbesondere Ihre IP-Adresse, Datum und Uhrzeit sowie Informationen zu Browser und Betriebssystem, um die Seite auszuliefern und die Sicherheit zu gewährleisten.`,
      'Rechtsgrundlage ist unser berechtigtes Interesse an einer zuverlässigen Bereitstellung (Art. 6 Abs. 1 lit. f DSGVO). Dabei können Daten in die USA übermittelt werden; GitHub ist nach dem EU-US Data Privacy Framework zertifiziert. Näheres in der Datenschutzerklärung von GitHub (docs.github.com, „GitHub General Privacy Statement“).',
      'Die Apps für Android und iOS werden nicht über GitHub Pages geladen.',
    ],
    links: [
      {
        label: 'Datenschutzerklärung von GitHub',
        url: 'https://docs.github.com/de/site-policy/privacy-policies/github-general-privacy-statement',
      },
    ],
  },
  ...ifAnalytics<PrivacySection>([
    {
      title: '3a. Reichweitenmessung (Umami)',
      paragraphs: [
        `Um zu sehen, wie viele Personen die App nutzen und welche Seiten gebraucht werden, setzen wir die quelloffene Software Umami ein. Sie läuft auf einem eigenen Server der Tutor:innen (${UMAMI_HOST}); es gibt keinen externen Analyse-Anbieter und keine Weitergabe an Dritte.`,
        'Beim Aufruf einer Seite werden an diesen Server übermittelt: in der Web-Version durch ein Skript von diesem Server die aufgerufene Seite, die verweisende Seite, Browser, Betriebssystem, Gerätetyp, Bildschirmgröße und Sprache; in der Android-App von der App selbst die Art der Seite ohne Kennungen (z. B. „Chat“, aber nicht welcher), App-Version, Android-Version, Bildschirmgröße und Sprache. Aus der IP-Adresse wird das Land bzw. die Region bestimmt. Die IP-Adresse selbst wird nicht gespeichert; zusammen mit den Browserangaben und einem regelmäßig wechselnden Zufallswert wird daraus nur eine nicht umkehrbare Kennung berechnet, mit der sich Besuche zählen lassen. Angaben aus Ihrem Konto (Name, E-Mail, Nachrichten) werden nicht übermittelt.',
        'Umami setzt keine Cookies und speichert nichts auf Ihrem Gerät. Wenn Sie in Ihrem Browser „Do Not Track“ eingeschaltet haben, wird Ihr Besuch in der Web-Version nicht gezählt; auch Werbe- bzw. Tracking-Blocker verhindern die Zählung.',
        `Rechtsgrundlage ist unser berechtigtes Interesse, die App anhand anonymer Nutzungszahlen zu verbessern (Art. 6 Abs. 1 lit. f DSGVO). Sie können dem jederzeit widersprechen (Art. 21 DSGVO), etwa mit „Do Not Track“ im Browser oder per E-Mail an ${c.email}. Die Statistiken enthalten keine Angaben, mit denen wir Sie erkennen können, und werden nach ${c.analyticsRetentionMonths} Monaten gelöscht.`,
      ],
      links: [{ label: 'Umami: Datenschutz und Funktionsweise', url: 'https://umami.is/docs' }],
    },
  ]),
  {
    title: '4. Speicherung auf Ihrem Gerät',
    paragraphs: [
      'Die App speichert im Speicher Ihres Geräts bzw. Browsers (Local Storage): Ihren Anmelde-Token, solange Sie angemeldet sind, die gewählte Sprache, wenn eingeschaltet die Push-Anmeldung des Browsers bzw. das Firebase-Token oder die UnifiedPush-Adresse der Android-App (siehe 8a) und, für die Anzeige ungelesener Nachrichten, pro Chat den Zeitpunkt der zuletzt gelesenen Nachricht (keine Nachrichteninhalte).',
      'Damit die App schnell startet und ohne Verbindung lesbar bleibt, speichert sie außerdem eine Kopie der zuletzt geladenen Daten: Wochenplan, Neuigkeiten und Ticket-Angebote sowie, wenn Sie angemeldet sind, Ihre Chats mit den jeweils neuesten Nachrichten, Umfragen samt Ihrer eigenen Stimmen, die Namen der Personen aus Ihren Chats und Ihre eigenen Tickets (für Tutor:innen statt der Tickets die Aufgabenliste). Die Angaben der Erstis für die Planung, fremde Tickets und Kontolisten werden nicht auf dem Gerät gespeichert. Bei jedem Start wird die Kopie durch die aktuellen Daten vom Server ersetzt.',
      'Beim Abmelden und beim Löschen des Kontos werden Anmelde-Token, Lesezeitpunkte und die Kopie Ihrer Chats und Tickets gelöscht. Die Kopie der öffentlichen Daten (Wochenplan, Neuigkeiten, Angebote) bleibt erhalten. Alle Originaldaten liegen auf dem Server.',
      'Diese Speicherung ist für die gewünschte Funktion technisch erforderlich (§ 25 Abs. 2 Nr. 2 TDDDG). Cookies zu Tracking-Zwecken setzen wir nicht. Sie können die Daten jederzeit löschen, indem Sie sich abmelden oder die Website-Daten im Browser löschen.',
    ],
  },
  {
    title: '5. Konto',
    paragraphs: [
      'Für Tickets und Chat brauchen Sie ein Konto. Dafür speichern wir: Name (ein Vorname genügt), E-Mail-Adresse, Passwort (nur als sicherer Hash, nicht im Klartext) und Ihre Rolle (Ersti, Tutor:in oder Admin). Für die Registrierung ist ein Aktivierungscode nötig; er wird geprüft, aber nicht gespeichert.',
      'Ihr Name ist für Tutor:innen und für Personen in gemeinsamen Gruppen sichtbar und erscheint bei Ihren Chatnachrichten. Ihre E-Mail-Adresse sehen nur die Administrator:innen des Servers.',
      'Rechtsgrundlage ist die Bereitstellung der von Ihnen gewünschten Funktionen (Art. 6 Abs. 1 lit. b DSGVO). Sie können Ihr Konto in der App jederzeit selbst löschen. Admins der O-Phase können Konten ebenfalls löschen, etwa bei falschen oder doppelten Registrierungen.',
      'Wenn Sie „Passwort vergessen?“ nutzen, schicken wir an Ihre E-Mail-Adresse einen Link zum Festlegen eines neuen Passworts. Die E-Mail enthält Ihren Namen und geht über das Postfach der Tutor:innen bei Proton Mail (Proton AG, Genf, Schweiz; für die Schweiz gilt ein Angemessenheitsbeschluss der EU-Kommission). Eine Kopie liegt dort im Ordner „Gesendet“. Andere E-Mails, etwa Werbung oder Newsletter, schicken wir nicht.',
    ],
    links: [{ label: 'Datenschutzerklärung von Proton', url: 'https://proton.me/de/legal/privacy' }],
  },
  {
    title: '5a. Angaben für die Planung',
    paragraphs: [
      'Erstis fragen wir beim ersten Öffnen der App, ob sie Alkohol trinken möchten, wie sie sich ernähren (alles, vegetarisch, vegan) und ob sie eine Notiz für die Planung haben. Wir nutzen das nur, um Essen, Getränke und Abende zu planen.',
      'Alle Angaben sind freiwillig: Bei jeder Frage können Sie „Keine Angabe“ wählen. Sehen können sie nur Sie selbst und die Admins der O-Phase, nicht die übrigen Tutor:innen oder andere Erstis. Sie können die Angaben jederzeit unter „Hilfe“ ändern; mit Ihrem Konto werden sie gelöscht.',
      'Rechtsgrundlage ist Ihre Einwilligung (Art. 6 Abs. 1 lit. a DSGVO). Soweit sich aus einer Angabe Rückschlüsse etwa auf religiöse Überzeugungen ziehen lassen, beruht die Verarbeitung auf Ihrer ausdrücklichen Einwilligung (Art. 9 Abs. 2 lit. a DSGVO). Sie können sie jederzeit widerrufen, indem Sie „Keine Angabe“ wählen oder Ihr Konto löschen. Bitte tragen Sie in die Notiz keine Gesundheitsdaten wie Allergien ein.',
    ],
  },
  {
    title: '6. Tickets und Zahlungen',
    paragraphs: [
      'Für kostenpflichtige Angebote (z. B. O-Phasen-Beitrag, Bouldern) wird bei den Tutor:innen bezahlt, bar oder mit Karte am Kartenlesegerät der O-Phase. Kartenzahlungen gehen auf das Bankkonto der Fachschaft. Gespeichert werden: Name, Ticket-Angebot, Ticket-Code, ob und wie (bar oder Karte) bezahlt wurde, welche:r Tutor:in das Geld angenommen hat, Zeitpunkt der Zahlung und ob Sie eingelassen wurden. Die App verarbeitet keine Bank- oder Kartendaten. Bei Kartenzahlung verarbeitet der Zahlungsdienstleister Viva.com (Viva Payment Services S.A., Griechenland) die Kartendaten in eigener Verantwortung; es gelten seine Datenschutzhinweise (viva.com).',
      'Wenn die O-Phase es anbietet, können Sie ein Ticket auch per PayPal („Freunde und Familie“) an das PayPal-Konto der Admins bezahlen. Die App reserviert dazu ein Ticket und zeigt Ihnen den Ticket-Code, den Sie bei PayPal als Notiz angeben. Die Zahlung selbst läuft nur bei PayPal (PayPal (Europe) S.à r.l. et Cie, S.C.A., Luxemburg), in eigener Verantwortung von PayPal; es gelten dessen Datenschutzhinweise. Die Admins sehen dort, wie bei jeder PayPal-Zahlung, Ihren PayPal-Namen und Ihre E-Mail-Adresse und gleichen die Zahlung über den Code mit dem Ticket ab. In der App wird nur gespeichert, dass das Ticket per PayPal bezahlt werden soll bzw. wurde und welche:r Admin das bestätigt hat; die App verbindet sich nicht mit PayPal.',
      'Bezahlte Tickets gehören zu den Kassenunterlagen der Fachschaft. Betrag, Angebot, Zeitpunkt, Zahlungsart (bar, Karte oder PayPal) und welche:r Tutor:in das Geld angenommen hat, bewahren wir deshalb auch nach dem Löschen Ihres Kontos auf, dann ohne Ihren Namen. Rechtsgrundlage ist die Pflicht der Fachschaft zur ordnungsgemäßen Buchführung (Art. 6 Abs. 1 lit. c DSGVO).',
      'Tutor:innen können in der App eintragen, was sie für die O-Phase mit eigenem Geld gekauft haben („Auslagen“): was, wie viel, wann, optional Laden, Programmpunkt, eine Notiz und ein Foto des Kassenbons. Das sehen nur die Person selbst und die Admins der O-Phase; Kassenbons sind nicht öffentlich abrufbar. Gespeichert wird außerdem, wer die Auslage wann zurückgezahlt hat. Auch Auslagen gehören zu den Kassenunterlagen der Fachschaft und bleiben deshalb nach dem Löschen des Kontos erhalten, mit dem Namen der Person, damit die Erstattung nachvollziehbar bleibt (Art. 6 Abs. 1 lit. c DSGVO).',
      'Ihr QR-Code in der App enthält nur Ihre Konto-ID und einen zufälligen Code, der zeigt, dass jemand ihn vor Ort gescannt hat. Tutor:innen scannen ihn mit der Kamera ihres Geräts für Tickets, andere Personen, um Ihnen zu schreiben oder Sie zu einer Gruppe hinzuzufügen; dabei werden keine Bilder gespeichert.',
      'Tickets können Sie nur selbst sehen; Tutor:innen sehen alle Tickets, um Zahlungen und Einlass zu organisieren. Rechtsgrundlage: Art. 6 Abs. 1 lit. b DSGVO.',
      'Tutor:innen können Personen ohne Konto auch nur mit Namen eintragen.',
    ],
    links: [
      {
        label: 'Datenschutzhinweise von Viva.com',
        url: 'https://www.viva.com/de-de/privacy-notice',
      },
      {
        label: 'Datenschutzerklärung von PayPal',
        url: 'https://www.paypal.com/de/legalhub/paypal/privacy-full',
      },
    ],
  },
  {
    title: '7. Chat und Ankündigungen',
    paragraphs: [
      'Chatnachrichten werden mit Ihrem Namen und Zeitpunkt gespeichert. Nachrichten in den Chats „Infos“ und „Alle“ sehen alle angemeldeten Personen, Nachrichten in Gruppen und Direktnachrichten nur deren Mitglieder. Im Chat „Vertrauensperson“ schreiben Sie vertraulich an die Admins: Ihn sehen nur Sie und die Personen, die gerade Admin sind, keine anderen Tutor:innen. Er wird nie mit anderen Diensten verbunden und mit Ihrem Konto gelöscht. Sie können eigene Nachrichten jederzeit löschen; Tutor:innen können Nachrichten in „Infos“ und „Alle“ zur Moderation löschen.',
      'Ankündigungen der Tutor:innen sind öffentlich und enthalten den Namen der postenden Person.',
      'Tutor:innen und Admins können im Chat Umfragen starten. Ihre Stimme wird mit Ihrem Konto gespeichert, damit Sie sie ändern oder zurückziehen können. Andere Personen, auch Tutor:innen und Admins, sehen nur die Gesamtzahlen. In sehr kleinen Gruppen lässt sich daraus aber erraten, wer wie abgestimmt hat.',
      'Einzelne Chats, etwa „Infos“ und „Alle“, können über den Matrix-Server der Tutor:innen mit einem Discord-Kanal oder einer Signal-Gruppe verbunden sein. Ihre Nachrichten und Reaktionen in diesen Chats werden dann mit Ihrem Namen dorthin übertragen und dort von Discord Inc. (USA) bzw. Signal Messenger LLC (USA) nach deren eigenen Datenschutzhinweisen verarbeitet. Nachrichten von dort erscheinen in der App mit dem Namen der Person und dem Dienst, z. B. „Anna (Discord)“. Löschen oder ändern Sie eine Nachricht, wird das dorthin weitergegeben. Direktnachrichten und der Chat „Vertrauensperson“ werden nie verbunden, private Gruppen nur mit Zustimmung aller Mitglieder.',
      'Bitte teilen Sie im Chat keine sensiblen Daten. Rechtsgrundlage: Art. 6 Abs. 1 lit. b DSGVO.',
    ],
  },
  {
    title: '8. Server',
    paragraphs: [
      `Konten, Tickets, Chat und Wochenplan liegen auf einem eigenen Server der Tutor:innen (${c.serverDomain}) mit der Software PocketBase. Es gibt keinen externen Cloud-Anbieter für diese Daten; nur Nachrichten in Chats, die mit Discord oder Signal verbunden sind, werden zusätzlich dorthin übertragen (siehe 7). Die Verbindung ist per HTTPS verschlüsselt.`,
      'Der Server protokolliert Anfragen (u. a. IP-Adresse, Zeitpunkt, aufgerufene Adresse) zur Abwehr von Missbrauch, z. B. für die Begrenzung von Anmeldeversuchen. Diese Protokolle werden nach wenigen Tagen automatisch gelöscht. Um das Erraten von Passwörtern und Aktivierungscodes zu verhindern, zählt der Server außerdem Fehlversuche pro Login-Name bzw. IP-Adresse, nur im Arbeitsspeicher; die Zähler verfallen nach 15 Minuten. Rechtsgrundlage: Art. 6 Abs. 1 lit. f DSGVO (Sicherheit des Dienstes).',
      'Vom Server werden regelmäßig Sicherungskopien erstellt; sie werden nach Ablauf der Löschfrist ebenfalls gelöscht.',
    ],
  },
  {
    title: '8a. Benachrichtigungen',
    paragraphs: [
      'Benachrichtigungen bei neuen Chatnachrichten, neuen Neuigkeiten, als Erinnerung vor Programmpunkten, wenn Tutor:innen ihren Standort teilen, eine Stunde bevor eine unbezahlte PayPal-Reservierung abläuft und (für Tutor:innen) bei Aufgaben, die Ihnen zugewiesen werden, sind freiwillig und nur an, wenn Sie sie in der App einschalten und im Browser erlauben. Dafür speichern wir pro Gerät die Push-Adresse, die Ihr Browser vergibt, zwei Schlüssel zum Verschlüsseln, die gewählte Sprache und worüber Sie informiert werden möchten (Nachrichten in „Alle“, Neuigkeiten, Erinnerungen, geteilte Standorte). Sehen kann das nur Ihr eigenes Konto.',
      'Zugestellt werden Benachrichtigungen über den Push-Dienst des Herstellers Ihres Browsers bzw. Geräts (z. B. Google für Chrome und Android, Apple für Safari und iPhone, Mozilla für Firefox); das lässt sich bei Web-Push technisch nicht vermeiden. Der Inhalt (Absender, Chat, Nachrichtentext) wird auf unserem Server Ende-zu-Ende verschlüsselt und ist nur auf Ihrem Gerät lesbar. Der Hersteller sieht nur, dass und wann eine Benachrichtigung an Ihr Gerät geht. Dabei können Daten in die USA übermittelt werden.',
      'In der Android-App laufen Benachrichtigungen über Firebase Cloud Messaging von Google (Google Ireland Ltd. bzw. Google LLC, USA). Dafür speichern wir statt Push-Adresse und Schlüsseln das Gerätekennzeichen (Token), das Firebase der App gibt. Anders als bei der Web-App ist der Inhalt hier nur auf dem Transportweg verschlüsselt: Google erhält Titel (Absender bzw. Chatname) und Text der Benachrichtigung, um sie an Ihr Handy zuzustellen. Dabei können Daten in die USA übermittelt werden. Wenn Sie das nicht möchten, nutzen Sie Benachrichtigungen in der Web-App oder lassen Sie sie aus.',
      'Alternativ kann die Android-App Benachrichtigungen über UnifiedPush empfangen, z. B. auf Handys ohne Google. Dann wählen Sie selbst eine Verteiler-App (z. B. ntfy) und damit deren Server. Wir speichern wie bei der Web-App die Push-Adresse, die diese App vergibt, und zwei Schlüssel; der Inhalt wird auf unserem Server Ende-zu-Ende verschlüsselt und ist nur auf Ihrem Handy lesbar. Der Betreiber des gewählten Push-Servers sieht nur, dass und wann eine Benachrichtigung an Ihr Gerät geht.',
      'Rechtsgrundlage ist Ihre Einwilligung (Art. 6 Abs. 1 lit. a DSGVO). Sie können Benachrichtigungen jederzeit in der App oder in den Browser-Einstellungen ausschalten; beim Abmelden und mit Ihrem Konto werden die Angaben gelöscht.',
    ],
    links: [
      { label: 'Datenschutzerklärung von Google', url: 'https://policies.google.com/privacy?hl=de' },
      { label: 'Datenschutz bei Firebase', url: 'https://firebase.google.com/support/privacy' },
      { label: 'Datenschutzrichtlinie von Apple', url: 'https://www.apple.com/de/legal/privacy/' },
      {
        label: 'Datenschutzhinweis von Mozilla (Firefox)',
        url: 'https://www.mozilla.org/de/privacy/firefox/',
      },
    ],
  },
  {
    title: '8b. Live-Standort der Tutor:innen',
    paragraphs: [
      'Tutor:innen können bei Programmpunkten wie der Campus-Tour oder Stadtführung freiwillig ihren Standort teilen, damit Erstis die Gruppe finden. Das ist nur an, wenn eine Tutor:in es selbst startet und dem Standortzugriff zustimmt, höchstens 3 Stunden am Stück und nur, solange die App offen ist (in der Android-App, die wir direkt als APK verteilen, auch bei gesperrtem Bildschirm; dann zeigt Android die ganze Zeit die Benachrichtigung „Standort wird geteilt“). Gespeichert wird nur der jeweils letzte Punkt (Koordinaten, Genauigkeit, Uhrzeit, Name und eine optionale Beschreibung), kein Verlauf. Sehen können ihn alle angemeldeten Konten der O-Phase.',
      'Beim Beenden, beim Abmelden und spätestens eine Minute nach Ablauf der gewählten Zeit wird der Standort vom Server gelöscht. Rechtsgrundlage ist die Einwilligung der Tutor:in (Art. 6 Abs. 1 lit. a DSGVO); sie lässt sich jederzeit mit „Teilen beenden“ widerrufen.',
      'Auf der Karte können sich alle auch selbst anzeigen lassen. Dieser eigene Standort wird nur auf Ihrem Gerät verwendet und nicht an uns gesendet.',
    ],
  },
  {
    title: '9. Karten',
    paragraphs: [
      'Einige Programmpunkte haben einen Link „Auf der Karte zeigen“ zu OpenStreetMap. Erst wenn Sie darauf tippen, wird die Seite der OpenStreetMap Foundation aufgerufen; dort gilt deren Datenschutzerklärung.',
      'Die Karte mit den Live-Standorten lädt ihre Kartenbilder von den Servern der OpenStreetMap Foundation. Dabei erhält die Foundation Ihre IP-Adresse und den gezeigten Kartenausschnitt, aber keine Angaben aus der App. Das passiert nur, wenn Sie die Karte öffnen.',
    ],
    links: [
      {
        label: 'Datenschutzerklärung der OpenStreetMap Foundation',
        url: 'https://osmfoundation.org/wiki/Privacy_Policy',
      },
    ],
  },
  {
    title: '10. Speicherdauer',
    paragraphs: [
      `Unbezahlte Tickets, Chatnachrichten, Umfragen, Angaben für die Planung und Ersti-Konten löschen wir nach der O-Phase, ${c.deletionDeadline.de}. Bei bezahlten Tickets entfernen wir dann die Namen; die Zahlungsangaben bewahren wir auf, solange es die Aufbewahrungsfristen für die Finanzen der Fachschaft verlangen. Konten von Tutor:innen bleiben bestehen, solange sie in der Gruppe aktiv sind. Den Wochenplan ohne Personenbezug behalten wir als Vorlage für das nächste Jahr.`,
    ],
  },
  {
    title: '11. Ihre Rechte',
    paragraphs: [
      'Sie haben das Recht auf Auskunft (Art. 15 DSGVO), Berichtigung (Art. 16), Löschung (Art. 17), Einschränkung der Verarbeitung (Art. 18), Datenübertragbarkeit (Art. 20) und Widerspruch gegen Verarbeitungen auf Grundlage berechtigter Interessen (Art. 21).',
      `Wenden Sie sich dafür an ${c.email}. Ihr Konto können Sie auch direkt in der App löschen.`,
      'Sie können sich außerdem bei einer Datenschutz-Aufsichtsbehörde beschweren, zum Beispiel beim Landesbeauftragten für den Datenschutz und die Informationsfreiheit Baden-Württemberg (baden-wuerttemberg.datenschutz.de).',
    ],
    links: [
      mail(),
      { label: 'Text der DSGVO', url: 'https://eur-lex.europa.eu/eli/reg/2016/679/oj?locale=de' },
      {
        label: 'Landesbeauftragter für den Datenschutz Baden-Württemberg',
        url: 'https://www.baden-wuerttemberg.datenschutz.de/',
      },
    ],
  },
  {
    title: '12. Änderungen',
    paragraphs: [`Stand: ${lastUpdated('de')}.`],
  },
];

/** English translation for people who don't read German; the German version applies. */
const PRIVACY_EN: PrivacySection[] = [
  {
    title: 'Note',
    paragraphs: ['This is a translation for your convenience. Only the German version is legally binding.'],
  },
  {
    title: '1. Controller',
    paragraphs: [
      `You can reach the controller for the processing of personal data in this app by email at ${c.email}.`,
      'The app is run on a voluntary basis by the tutor group "Studier Langsam" for the O-Phase (orientation week). It is not a service of KIT.',
    ],
    links: [mail()],
  },
  {
    title: '2. Principle',
    paragraphs: [
      UMAMI_HOST
        ? 'We only store what is needed to organise the O-Phase. There is no tracking across websites, no advertising, no analytics cookies and no sharing with third parties for advertising. The app counts visits anonymously with our own analytics server (see 3a).'
        : 'We only store what is needed to organise the O-Phase. There is no tracking, no advertising, no analytics and no sharing with third parties for advertising.',
      'The weekly plan, news and FAQ can be used without an account.',
    ],
  },
  {
    title: '3. Opening the web app (GitHub Pages)',
    paragraphs: [
      `The web version at ${c.webDomain} is served via GitHub Pages (GitHub, Inc., USA, a Microsoft company). When you open it, GitHub processes the connection data that is technically required, in particular your IP address, date and time, and information about your browser and operating system, to deliver the page and keep it secure.`,
      'The legal basis is our legitimate interest in reliable delivery (Art. 6(1)(f) GDPR). Data may be transferred to the USA; GitHub is certified under the EU-US Data Privacy Framework. See GitHub\'s privacy statement (docs.github.com, "GitHub General Privacy Statement") for details.',
      'The Android and iOS apps are not loaded via GitHub Pages.',
    ],
    links: [
      {
        label: "GitHub's privacy statement",
        url: 'https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement',
      },
    ],
  },
  ...ifAnalytics<PrivacySection>([
    {
      title: '3a. Visitor statistics (Umami)',
      paragraphs: [
        `To see how many people use the app and which pages are needed, we use the open-source software Umami. It runs on the tutors' own server (${UMAMI_HOST}); there is no external analytics provider and nothing is shared with third parties.`,
        'When you open a page, this server receives: in the web version, through a script from this server, the page opened, the referring page, browser, operating system, device type, screen size and language; in the Android app, from the app itself, the kind of page without any ids (e.g. "chat", but not which one), app version, Android version, screen size and language. The country or region is derived from the IP address. The IP address itself is not stored; together with the browser details and a regularly changing random value it is only used to compute an irreversible identifier for counting visits. Nothing from your account (name, email, messages) is sent.',
        'Umami sets no cookies and stores nothing on your device. If you have switched on "Do Not Track" in your browser, your visit to the web version is not counted; ad or tracking blockers also prevent counting.',
        `The legal basis is our legitimate interest in improving the app based on anonymous usage figures (Art. 6(1)(f) GDPR). You can object at any time (Art. 21 GDPR), for example with "Do Not Track" in your browser or by email to ${c.email}. The statistics contain nothing that lets us recognise you and are deleted after ${c.analyticsRetentionMonths} months.`,
      ],
      links: [{ label: 'Umami: privacy and how it works', url: 'https://umami.is/docs' }],
    },
  ]),
  {
    title: '4. Storage on your device',
    paragraphs: [
      'In your device\'s or browser\'s storage (local storage), the app keeps your login token while you are logged in, the language you chose, the browser\'s push registration or the Android app\'s Firebase token or UnifiedPush address if you turned notifications on (see 8a) and, to show unread messages, the time of the last message you read in each chat (no message content).',
      'So that the app starts quickly and stays readable without a connection, it also keeps a copy of the data it last loaded: the week plan, news and ticket offers and, when you are logged in, your chats with their newest messages, polls with your own votes, the names of the people in your chats and your own tickets (for tutors the task list instead of tickets). The Erstis\' planning answers, other people\'s tickets and account lists are never stored on the device. Every start replaces the copy with current data from the server.',
      'Logging out or deleting your account deletes the login token, the read times and the copy of your chats and tickets. The copy of the public data (week plan, news, offers) stays. All original data is on the server.',
      'This storage is technically necessary for the function you asked for (Section 25(2) no. 2 TDDDG). We do not set tracking cookies. You can delete the data at any time by logging out or clearing the site data in your browser.',
    ],
  },
  {
    title: '5. Account',
    paragraphs: [
      'You need an account for tickets and chat. For it we store: your name (a first name is enough), email address, password (only as a secure hash, never in plain text) and your role (Ersti, tutor or admin). Signing up needs an activation code; it is checked but not stored.',
      'Your name is visible to tutors and to people in groups you share, and it is shown with your chat messages. Only the server administrators see your email address.',
      'The legal basis is providing the features you asked for (Art. 6(1)(b) GDPR). You can delete your account in the app yourself at any time. O-Phase admins can also delete accounts, for example duplicate or false sign-ups.',
      'If you use "Forgot your password?", we send a link for setting a new password to your e-mail address. The e-mail contains your name and is sent through the tutors\' mailbox at Proton Mail (Proton AG, Geneva, Switzerland; an EU Commission adequacy decision applies to Switzerland). A copy stays there in the "Sent" folder. We send no other e-mails, such as advertising or newsletters.',
    ],
    links: [{ label: "Proton's privacy policy", url: 'https://proton.me/legal/privacy' }],
  },
  {
    title: '5a. Answers for planning',
    paragraphs: [
      'When Erstis first open the app, we ask whether they would like to drink alcohol, how they eat (everything, vegetarian, vegan) and whether they have a note for the planning. We only use this to plan food, drinks and evenings.',
      'All answers are voluntary: you can choose "No answer" for every question. Only you and the O-Phase admins can see them, not the other tutors or other Erstis. You can change them at any time under "Help"; they are deleted with your account.',
      'The legal basis is your consent (Art. 6(1)(a) GDPR). Where an answer might allow conclusions about, for example, religious beliefs, the processing is based on your explicit consent (Art. 9(2)(a) GDPR). You can withdraw it at any time by choosing "No answer" or deleting your account. Please do not enter health data such as allergies in the note.',
    ],
  },
  {
    title: '6. Tickets and payments',
    paragraphs: [
      'Paid offers (e.g. the O-Phase fee, bouldering) are paid to the tutors, in cash or by card on the O-Phase card reader. Card payments go to the Fachschaft\'s bank account. We store: name, ticket offer, ticket code, whether and how (cash or card) it was paid, which tutor took the money, when it was paid and whether you were let in. The app processes no bank or card details. For card payments, the payment service provider Viva.com (Viva Payment Services S.A., Greece) processes the card data under its own responsibility; its privacy notice applies (viva.com).',
      'If the O-Phase offers it, you can also pay a ticket with PayPal ("Friends and Family") to the admins\' PayPal account. The app reserves a ticket for this and shows you the ticket code, which you write in the note on PayPal. The payment itself only happens at PayPal (PayPal (Europe) S.à r.l. et Cie, S.C.A., Luxembourg), under PayPal\'s own responsibility; its privacy statement applies. As with any PayPal payment, the admins see your PayPal name and e-mail address there and match the payment to the ticket by its code. The app only stores that the ticket is to be or was paid with PayPal and which admin confirmed it; the app does not connect to PayPal.',
      'Paid tickets are part of the Fachschaft\'s financial records. We therefore keep the amount, offer, time, payment method (cash, card or PayPal) and which tutor took the money even after your account is deleted, then without your name. The legal basis is the Fachschaft\'s duty to keep proper accounts (Art. 6(1)(c) GDPR).',
      'Tutors can enter in the app what they bought for the O-Phase with their own money ("expenses"): what, how much, when, and optionally the shop, programme item, a note and a photo of the receipt. Only that person and the O-Phase admins can see it; receipts are not publicly accessible. We also store who paid the expense back and when. Expenses are part of the Fachschaft\'s financial records too, so they are kept after the account is deleted, with the person\'s name, so the reimbursement stays traceable (Art. 6(1)(c) GDPR).',
      'Your QR code in the app only contains your account ID and a random code that shows someone scanned it in person. Tutors scan it with their device\'s camera for tickets, other people to message you or add you to a group; no images are stored.',
      'Only you can see your tickets; tutors see all tickets to organise payments and entry. Legal basis: Art. 6(1)(b) GDPR.',
      'Tutors can also add people without an account, by name only.',
    ],
    links: [
      {
        label: "Viva.com's privacy notice",
        url: 'https://www.viva.com/en-eu/privacy-notice',
      },
      {
        label: "PayPal's privacy statement",
        url: 'https://www.paypal.com/de/legalhub/paypal/privacy-full?locale.x=en_DE',
      },
    ],
  },
  {
    title: '7. Chat and announcements',
    paragraphs: [
      'Chat messages are stored with your name and the time. Messages in the "Infos" and "Alle" chats are visible to everyone who is logged in, messages in groups and direct chats only to their members. In the "Trusted contact" chat you write confidentially to the admins: only you and whoever is currently an admin see it, no other tutors. It is never connected to other services and is deleted with your account. You can delete your own messages at any time; tutors can delete messages in "Infos" and "Alle" for moderation.',
      'Announcements by the tutors are public and include the name of the person who posted them.',
      'Tutors and admins can start polls in the chat. Your vote is stored with your account so you can change or withdraw it. Other people, including tutors and admins, only see the totals. In very small groups, however, it may be possible to guess who voted how.',
      'Some chats, such as "Infos" and "Alle", may be connected to a Discord channel or a Signal group through the tutors\' Matrix server. Your messages and reactions in these chats are then passed there with your name and processed by Discord Inc. (USA) or Signal Messenger LLC (USA) under their own privacy notices. Messages from there appear in the app with the person\'s name and the service, e.g. "Anna (Discord)". If you delete or change a message, that is passed on too. Direct messages and the "Trusted contact" chat are never connected, private groups only if all members agree.',
      'Please do not share sensitive data in the chat. Legal basis: Art. 6(1)(b) GDPR.',
    ],
  },
  {
    title: '8. Server',
    paragraphs: [
      `Accounts, tickets, chat and the weekly plan are stored on the tutors' own server (${c.serverDomain}) running PocketBase. No external cloud provider is used for this data; only messages in chats connected to Discord or Signal are also passed there (see 7). The connection is encrypted with HTTPS.`,
      'The server logs requests (including IP address, time and requested address) to prevent abuse, e.g. to limit login attempts. These logs are deleted automatically after a few days. To stop people guessing passwords and activation codes, the server also counts failed attempts per login name or IP address, in memory only; the counters expire after 15 minutes. Legal basis: Art. 6(1)(f) GDPR (security of the service).',
      'Backups of the server are made regularly; they are also deleted once the deletion deadline has passed.',
    ],
  },
  {
    title: '8a. Notifications',
    paragraphs: [
      'Notifications for new chat messages, new news posts, as reminders before programme items, when tutors share their location, an hour before an unpaid PayPal reservation runs out and (for tutors) for tasks assigned to you are voluntary and only on if you turn them on in the app and allow them in your browser. For this we store, per device, the push address your browser assigns, two keys for encryption, the language you chose and what you want to hear about (messages in "Alle", news, reminders, shared locations). Only your own account can see this.',
      'Notifications are delivered through the push service of the maker of your browser or device (e.g. Google for Chrome and Android, Apple for Safari and iPhone, Mozilla for Firefox); with web push this cannot be avoided. The content (sender, chat, message text) is end-to-end encrypted on our server and can only be read on your device. The maker only sees that and when a notification goes to your device. Data may be transferred to the USA in the process.',
      'In the Android app, notifications go through Google\'s Firebase Cloud Messaging (Google Ireland Ltd. or Google LLC, USA). Instead of a push address and keys, we store the device identifier (token) that Firebase gives the app. Unlike the web app, the content is only encrypted in transit here: Google receives the title (sender or chat name) and text of the notification in order to deliver it to your phone. Data may be transferred to the USA in the process. If you don\'t want this, use notifications in the web app or leave them off.',
      'Alternatively, the Android app can receive notifications through UnifiedPush, for example on phones without Google. You then choose a distributor app (such as ntfy) and with it its server. As with the web app, we store the push address that app hands out and two keys; the content is encrypted end to end on our server and can only be read on your phone. The operator of the push server you chose only sees that and when a notification goes to your device.',
      'The legal basis is your consent (Art. 6(1)(a) GDPR). You can turn notifications off at any time in the app or in your browser settings; the data is deleted when you log out and with your account.',
    ],
    links: [
      { label: "Google's privacy policy", url: 'https://policies.google.com/privacy?hl=en' },
      { label: 'Privacy at Firebase', url: 'https://firebase.google.com/support/privacy' },
      { label: "Apple's privacy policy", url: 'https://www.apple.com/legal/privacy/' },
      { label: "Mozilla's privacy notice (Firefox)", url: 'https://www.mozilla.org/en-US/privacy/firefox/' },
    ],
  },
  {
    title: "8b. Tutors' live location",
    paragraphs: [
      'During events like the campus tour or city tour, tutors can choose to share their location so Erstis can find the group. It is only on when a tutor starts it themselves and allows location access, for at most 3 hours at a time and only while the app is open (in the Android app we hand out directly as an APK, also with the screen locked; Android then shows the notification "Sharing location" the whole time). Only the latest point is stored (coordinates, accuracy, time, name and an optional description), no history. All logged-in accounts of the O-Phase can see it.',
      "The location is deleted from the server when sharing stops, on logout, and at the latest one minute after the chosen time runs out. The legal basis is the tutor's consent (Art. 6(1)(a) GDPR), which they can withdraw at any time with \"Stop sharing\".",
      'Everyone can also show themselves on the map. This own location is only used on your device and is not sent to us.',
    ],
  },
  {
    title: '9. Maps',
    paragraphs: [
      'Some events have a "Show on map" link to OpenStreetMap. The OpenStreetMap Foundation\'s site is only opened when you tap it; its privacy policy applies there.',
      "The live location map loads its map images from the OpenStreetMap Foundation's servers. The Foundation receives your IP address and the map area shown, but no data from the app. This only happens when you open the map.",
    ],
    links: [
      {
        label: "OpenStreetMap Foundation's privacy policy",
        url: 'https://osmfoundation.org/wiki/Privacy_Policy',
      },
    ],
  },
  {
    title: '10. Retention',
    paragraphs: [
      `We delete unpaid tickets, chat messages, polls, planning answers and Ersti accounts after the O-Phase, ${c.deletionDeadline.en}. For paid tickets we then remove the names and keep the payment details as long as the retention periods for the Fachschaft\'s finances require. Tutor accounts are kept as long as they are active in the group. We keep the weekly plan, without personal data, as a template for next year.`,
    ],
  },
  {
    title: '11. Your rights',
    paragraphs: [
      'You have the right of access (Art. 15 GDPR), rectification (Art. 16), erasure (Art. 17), restriction of processing (Art. 18), data portability (Art. 20) and to object to processing based on legitimate interests (Art. 21).',
      `To use them, contact ${c.email}. You can also delete your account directly in the app.`,
      'You can also complain to a data protection supervisory authority, for example the State Commissioner for Data Protection and Freedom of Information of Baden-Württemberg (baden-wuerttemberg.datenschutz.de).',
    ],
    links: [
      mail(),
      { label: 'Text of the GDPR', url: 'https://eur-lex.europa.eu/eli/reg/2016/679/oj?locale=en' },
      {
        label: 'Data protection authority of Baden-Württemberg',
        url: 'https://www.baden-wuerttemberg.datenschutz.de/',
      },
    ],
  },
  {
    title: '12. Changes',
    paragraphs: [`Last updated: ${lastUpdated('en')}.`],
  },
];

export const PRIVACY_SECTIONS: Record<Lang, PrivacySection[]> = { de: PRIVACY_DE, en: PRIVACY_EN };
