# SchildiApp 🐢

App für die Tutor:innen von [Studier Langsam](https://studierlangsam.de/), um die O-Phase (Informatik/Mathe, KIT) gemeinsam zu organisieren. Eine Codebasis für **Android, iOS und Web**, gebaut mit [Expo](https://expo.dev) (React Native, TypeScript, Expo Router).

## Was die App kann (erste Version)

- **Wochenplan**: alle Programmpunkte Montag bis Samstag, vorbefüllt mit dem Plan von der Website. Programmpunkte anlegen, bearbeiten, löschen; Zeit, Ort und Notizen.
- **Leitung**: pro Programmpunkt festlegen, welche Tutor:innen ihn betreuen.
- **Aufgaben**: To-dos (Pizza bestellen, Halle reservieren, …), optional einem Programmpunkt zugeordnet, mit Zuständigen. Filter: Offen, Meine, Ohne Zuständige, Erledigt.
- **Team**: Tutor:innen-Liste mit Überblick, wer wie viel übernimmt; „Das bin ich“ für die eigene Aufgabenansicht.

Die Daten liegen bisher **nur lokal auf dem Gerät** (AsyncStorage bzw. localStorage im Browser). Ein gemeinsames Backend mit Login ist der nächste Schritt; der Store in `src/store/ophase-store.tsx` ist so gebaut, dass dafür nur Laden/Speichern ausgetauscht werden muss.

## Entwickeln

```bash
npm install
npx expo start        # dann a = Android, i = iOS, w = Web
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
    (tabs)/            Wochenplan, Aufgaben, Team
    event/[id].tsx     Programmpunkt bearbeiten, Leitung, Aufgaben
  components/          UI-Bausteine
  data/                Typen und Startdaten (seed.ts)
  store/               Zustand + Speicherung
```
