# SchildiApp 🐢

App zur O-Phase von [Studier Langsam](https://studierlangsam.de/) (Informatik/Mathe, KIT): für Erstis zum Nachschauen und für Tutor:innen zum gemeinsamen Organisieren. Eine Codebasis für **Android, iOS und Web**, gebaut mit [Expo](https://expo.dev) (React Native, TypeScript, Expo Router).

## Installieren

- **Android über F-Droid (empfohlen):** in der [F-Droid-App](https://f-droid.org) unter Einstellungen → Paketquellen die Quelle `https://fdroid.nyxnord.de/fdroid/repo` hinzufügen (Fingerabdruck `B8749FF43B4BB3E1CDFFE2989ADEE52BA25D40EE479E3624DC5FDA19202B2B9D`) und „SchildiApp“ installieren. F-Droid meldet dann neue Versionen von selbst.
- **Android direkt:** die APK aus den [GitHub-Releases](https://github.com/LundiNord/SchildiApp/releases) herunterladen und öffnen. Updates muss man hier selbst holen.
- **Web:** <https://schildi.nyxnord.de>

Beide Android-Wege nutzen dieselbe Signatur, man kann also zwischen ihnen wechseln, ohne die App neu zu installieren.

## Was die App kann

Welche Ansicht man sieht, legt das Konto fest: Wer sich mit dem Tutor-Aktivierungscode registriert, bekommt die Tutor:innen-Ansicht, alle anderen (auch ohne Anmeldung) die Ersti-Ansicht.

### Ersti-Ansicht (`/ersti`)

- **Plan**: Wochenplan zum Nachschauen, mit Orten und Kartenlinks.
- **News**: Ankündigungen der Tutor:innen, Angepinntes oben.
- **Tickets**: persönlicher QR-Code und die eigenen Tickets (bezahlt / reserviert); optional per PayPal bezahlen, mit dem Ticket-Code als Notiz.
- **Chat**: gemeinsamer Chat mit allen Erstis und Tutor:innen.
- **Hilfe**: häufige Fragen und Beratungsangebote (Fachschaft, Nightline, PBS, AStA). Inhalte in `src/data/info.ts`.

### Tutor:innen-Ansicht (`/tutor`)

- **Wochenplan**: alle Programmpunkte Montag bis Samstag, vorbefüllt mit dem Plan von der Website. Programmpunkte anlegen, bearbeiten, löschen; Zeit, Ort und Notizen.
- **Leitung**: pro Programmpunkt festlegen, welche Tutor:innen ihn betreuen.
- **Aufgaben**: To-dos (Pizza bestellen, Halle reservieren, …), optional einem Programmpunkt zugeordnet, mit Zuständigen. Filter: Offen, Meine, Ohne Zuständige, Erledigt.
- **Tickets**: Angebote wie O-Phasen-Beitrag oder Bouldern; Erstis per QR-Code scannen oder per Name eintragen, Barzahlung festhalten (inkl. wer das Geld hat), PayPal-Zahlungen bestätigen (nur Admins), Plätze begrenzen, Einlass abhaken.
- **Chat**: wie bei den Erstis, plus Moderation.
- **Mehr**: Ankündigungen posten und anpinnen, Team-Überblick, Konto.

## Server

Gemeinsame Daten, Login und Chat laufen über einen selbst gehosteten [PocketBase](https://pocketbase.io)-Server in Docker. Anleitung: [`server/README.md`](server/README.md).

Die App braucht den Server: Ohne `EXPO_PUBLIC_PB_URL` zeigt sie nur einen Hinweis. Zum Entwickeln lässt sich PocketBase auch lokal starten (siehe Server-Anleitung).

## Web-App auf GitHub Pages

Bei jedem Push auf `main` baut `.github/workflows/pages.yml` die Web-App und veröffentlicht sie unter `https://schildi.nyxnord.de`.

Optional, Reichweitenmessung mit dem eigenen [Umami](https://umami.is)-Server (ohne Cookies): Repo-Variablen `UMAMI_URL` (Adresse des Umami-Servers, z. B. `https://stats.example.org`; eine Adresse, die auf `.js` endet, wird als Skript-Adresse genommen) und `UMAMI_WEBSITE_ID` (die Website-ID aus Umami). Fehlt eine der beiden, lädt die Web-App kein Analyse-Skript und die Datenschutzerklärung erwähnt Umami nicht. Für die Android-App dieselben Werte als `EXPO_PUBLIC_UMAMI_URL` und `EXPO_PUBLIC_UMAMI_WEBSITE_ID` in `eas.json` (unter `env` des Build-Profils) eintragen; die App schickt dann jeden Bildschirm ohne IDs (z. B. `/chat/[id]`) an Umamis `/api/send`, mit Hostname `app-android`. Ohne die Werte zählt die App nichts.

## Entwickeln

```bash
npm install
EXPO_PUBLIC_PB_URL=https://server.schildi.nyxnord.de npx expo start   # dann a = Android, i = iOS, w = Web
```

Auf dem Handy geht es am schnellsten mit der App [Expo Go](https://expo.dev/go) und dem QR-Code aus `expo start`.

```bash
npx tsc --noEmit      # Typecheck
npx expo lint         # Lint
npx expo export -p web   # statischer Web-Build nach dist/ (Single-Page-App)
```

Builds für die Stores laufen über [EAS](https://docs.expo.dev/eas/): `npx eas-cli@latest build`.

### Android-APK mit Live-Standort im Hintergrund

Normale Builds teilen den Live-Standort der Tutor:innen nur, solange die App offen ist (so geht die App ohne Extra-Prüfung durch Google Play). Für eine APK, die ihr direkt weitergebt, kann die App auch bei gesperrtem Bildschirm weiter teilen. Android zeigt dann die ganze Zeit die Benachrichtigung „Standort wird geteilt“ (ein Vordergrunddienst). Dafür braucht es keine Erlaubnis „Immer erlauben“, nur „Während der Nutzung der App“.

```bash
LIVE_BACKGROUND=1 npx expo run:android --variant release          # lokal
npx eas-cli@latest build -p android --profile apk                  # APK über EAS (Profil in eas.json)
```

Das Profil `apk` in `eas.json` setzt `LIVE_BACKGROUND=1`, das Profil `production` (für die Stores) nicht. Diesen Build **nicht** bei Google Play hochladen: Dort bräuchte der Vordergrunddienst eine eigene Erklärung samt Video. Akku-Sparmodi mancher Hersteller (z. B. Samsung, Xiaomi) können den Dienst trotzdem beenden; dann in den Android-Einstellungen den Akku-Sparmodus für die App ausschalten.

Die Android-Builds enthalten nur Code für 64-Bit-ARM-Geräte (`arm64-v8a`, alle aktuellen Handys), mit komprimierten nativen Bibliotheken, R8-Minify und Ressourcen-Shrinking (`expo-build-properties` in `app.json`). Das hält die APK klein. Alte 32-Bit-Handys und x86-Emulatoren können sie nicht installieren; für einen x86-Emulator lokal `npx expo run:android` nutzen (Debug-Builds bauen für das verbundene Gerät).

## Aufbau

```
src/
  app/                 Screens (Expo Router, dateibasiert)
    index.tsx          leitet je nach Konto zur Ersti- oder Tutor:innen-Ansicht
    login.tsx          Anmelden / Konto erstellen
    ersti/             Plan, News, Tickets, Chat, Hilfe
    tutor/             Plan, Aufgaben, Tickets, Chat, Mehr
    event/[id].tsx     Programmpunkt bearbeiten, Leitung, Aufgaben
    offer/[id].tsx     Ticket-Angebot: Verkauf, Zahlungen, Einlass
    chat/              Chat, neue Direktchats und Gruppen, Umfragen
    live.tsx           Live-Standort teilen und Karte
    scan.tsx           QR-Code scannen
  components/          UI-Bausteine
  data/                Typen, FAQ und Kontakte (info.ts), Datenschutztext
  backend/             PocketBase-Client und Abgleich
  store/               Zustand, synchron mit dem Server
  i18n/                Texte auf Deutsch (de.ts) und Englisch (en.ts)
  push/                Push-Benachrichtigungen (Web Push und Android)
  live/                Live-Standort der Tutor:innen
server/                Docker Compose, PocketBase-Schema, Hooks und Push-Dienst
```
