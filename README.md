# SchildiApp 🐢

App zur O-Phase von [Studier Langsam](https://studierlangsam.de/) (Informatik/Mathe, KIT): für Erstis zum Nachschauen und für Tutor:innen zum gemeinsamen Organisieren. Eine Codebasis für **Android, iOS und Web**, gebaut mit [Expo](https://expo.dev) (React Native, TypeScript, Expo Router).

## Was die App kann (erste Version)

Beim ersten Start wählt man „Ich bin Ersti“ oder „Ich bin Tutor:in“ (später umschaltbar).

### Ersti-Ansicht (`/ersti`)

- **Plan**: Wochenplan zum Nachschauen, mit Orten und Kartenlinks.
- **News**: Ankündigungen der Tutor:innen, Angepinntes oben.
- **Tickets**: persönlicher QR-Code und die eigenen Tickets (bezahlt / reserviert).
- **Chat**: gemeinsamer Chat mit allen Erstis und Tutor:innen.
- **Hilfe**: häufige Fragen und Beratungsangebote (Fachschaft, Nightline, PBS, AStA). Inhalte in `src/data/info.ts`.

### Tutor:innen-Ansicht (`/tutor`)

- **Wochenplan**: alle Programmpunkte Montag bis Samstag, vorbefüllt mit dem Plan von der Website. Programmpunkte anlegen, bearbeiten, löschen; Zeit, Ort und Notizen.
- **Leitung**: pro Programmpunkt festlegen, welche Tutor:innen ihn betreuen.
- **Aufgaben**: To-dos (Pizza bestellen, Halle reservieren, …), optional einem Programmpunkt zugeordnet, mit Zuständigen. Filter: Offen, Meine, Ohne Zuständige, Erledigt.
- **Tickets**: Angebote wie O-Phasen-Beitrag oder Bouldern; Erstis per QR-Code scannen oder per Name eintragen, Barzahlung festhalten (inkl. wer das Geld hat), Plätze begrenzen, Einlass abhaken.
- **Chat**: wie bei den Erstis, plus Moderation.
- **Mehr**: Ankündigungen posten und anpinnen, Team-Überblick, Konto.

## Server

Gemeinsame Daten, Login und Chat laufen über einen selbst gehosteten [PocketBase](https://pocketbase.io)-Server in Docker. Anleitung: [`server/README.md`](server/README.md).

Ist `EXPO_PUBLIC_PB_URL` nicht gesetzt, läuft die App im **Demo-Modus**: alles bleibt auf dem Gerät, praktisch zum Ausprobieren.

## Web-App auf GitHub Pages

Bei jedem Push auf `main` baut `.github/workflows/pages.yml` die Web-App und veröffentlicht sie unter `https://lundinord.github.io/SchildiApp/`. Einmalig einrichten:

1. Settings → Pages → Source: **GitHub Actions**
2. Settings → Secrets and variables → Actions → Variables: `PB_URL` = Adresse des PocketBase-Servers

## Entwickeln

```bash
npm install
npx expo start        # dann a = Android, i = iOS, w = Web
EXPO_PUBLIC_PB_URL=https://api.example.org npx expo start   # mit Server
```

Auf dem Handy geht es am schnellsten mit der App [Expo Go](https://expo.dev/go) und dem QR-Code aus `expo start`.

```bash
npx tsc --noEmit      # Typecheck
npx expo lint         # Lint
npx expo export -p web   # statischer Web-Build nach dist/ (Single-Page-App)
```

Builds für die Stores laufen über [EAS](https://docs.expo.dev/eas/): `npx eas-cli@latest build`.

## Aufbau

```
src/
  app/                 Screens (Expo Router, dateibasiert)
    welcome.tsx        Rollenwahl
    login.tsx          Anmelden / Konto erstellen
    ersti/             Plan, News, Tickets, Chat, Hilfe
    tutor/             Plan, Aufgaben, Tickets, Chat, Mehr
    event/[id].tsx     Programmpunkt bearbeiten, Leitung, Aufgaben
    offer/[id].tsx     Ticket-Angebot: Verkauf, Zahlungen, Einlass
    scan.tsx           QR-Code scannen
  components/          UI-Bausteine
  data/                Typen, Startdaten (seed.ts), FAQ und Kontakte (info.ts)
  backend/             PocketBase-Client und Abgleich
  store/               Zustand, lokal oder über den Server
server/                Docker Compose, PocketBase-Schema und Zugriffsregeln
```
