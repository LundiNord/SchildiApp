# SchildiApp-Server (PocketBase)

Ein Docker-Container mit [PocketBase](https://pocketbase.io) (Datenbank, Login, Echtzeit für den Chat) hinter [Caddy](https://caddyserver.com) für HTTPS. Kostet nichts außer dem Server, auf dem es läuft.

## Was du brauchst

- Einen Server mit Docker und Docker Compose
- Eine (Sub-)Domain, die auf den Server zeigt, z. B. `api.studierlangsam.de`
- Offene Ports 80 und 443 (80 nur für das Let's-Encrypt-Zertifikat)

## Einrichten

```bash
git clone https://github.com/LundiNord/SchildiApp.git
cd SchildiApp/server
cp .env.example .env        # PB_DOMAIN und SIGNUP_CODE setzen
docker compose up -d --build
```

Beim ersten Start legt PocketBase die Tabellen an und füllt den Wochenplan aus `pb_migrations/`.

Dann das Admin-Konto anlegen:

```bash
docker compose exec pocketbase /pb/pocketbase superuser upsert admin@example.org 'ein-langes-passwort' --dir=/pb/pb_data
```

Das Dashboard ist unter `https://<deine-domain>/_/` erreichbar.

### Im Dashboard einmal einstellen

1. **Settings → Application**: App-Name „SchildiApp“, App-URL = Adresse der Web-App.
2. **Settings → Rate limiting**: einschalten (schützt Login und Registrierung vor Durchprobieren).
3. **Settings → Backups**: automatische Backups einschalten, z. B. täglich (`0 3 * * *`), 7 behalten.
4. Optional **Settings → Mail settings**: SMTP eintragen, damit „Passwort vergessen“ funktioniert.

### Aktivierungscode

Ein Konto kann nur erstellen, wer den Aktivierungscode kennt. Der Server prüft ihn (`pb_hooks/signup_code.pb.js`), die App fragt ihn nur ab.

- Festlegen in `.env` als `SIGNUP_CODE`, danach `docker compose up -d`.
- Weitergeben z. B. bei der Begrüßung oder im Discord.
- Ändern sperrt neue Registrierungen mit dem alten Code, bestehende Konten bleiben. Leer lassen schließt die Registrierung ganz.
- Admins können im Dashboard weiterhin Konten ohne Code anlegen.

### Tutor:innen freischalten

Alle erstellen ihr Konto in der App. Danach im Dashboard unter **Collections → users** beim Konto das Feld `role` auf `tutor` setzen. In der App auf „Erneut prüfen“ tippen.

Nur Admins können Rollen ändern. Über die App oder die API kann sich niemand selbst zur Tutor:in machen.

## Wer darf was

| Daten | Ohne Login | Erstis | Tutor:innen |
|---|---|---|---|
| Wochenplan, Neuigkeiten, Ticket-Angebote | lesen | lesen | alles |
| Tickets | – | nur die eigenen lesen | alles |
| Chat | – | lesen, schreiben, eigene löschen | alles, auch moderieren |
| Aufgaben, Konten anderer | – | – | lesen (Aufgaben auch bearbeiten) |

Festgelegt in `pb_migrations/1765400000_init_schildi.js`.

## Sicherheit

- Von außen ist nur Caddy erreichbar (HTTPS). PocketBase selbst hat keinen offenen Port.
- Starkes Admin-Passwort, und das Dashboard (`/_/`) nur selbst benutzen.
- Updates: `PB_VERSION` in `.env` erhöhen und `docker compose up -d --build`. Caddy: `docker compose pull && docker compose up -d`.
- Konten gibt es nur mit Aktivierungscode (siehe oben). Wird der Code öffentlich, einfach in `.env` ändern.

## Datenschutz

Gespeichert werden nur: Name und E-Mail der Konten, Tickets (Name, bezahlt ja/nein, bei wem bar bezahlt) und Chatnachrichten. Weil das personenbezogene Daten sind:

- In der App bzw. auf der Website kurz erklären, was gespeichert wird und wofür.
- **Nach der O-Phase löschen**: im Dashboard die Collections `tickets` und `messages` leeren und Ersti-Konten entfernen (Collection `users`, Filter `role != "tutor"`).
- Backups mit denselben Daten ebenfalls nach einer Frist löschen.

## Backups

PocketBase speichert alles im Ordner `pb_data/` (SQLite). Die eingebauten Backups landen in `pb_data/backups/`. Kopiere sie zusätzlich auf einen anderen Rechner, z. B.:

```bash
rsync -a server:/pfad/zu/SchildiApp/server/pb_data/backups/ ./schildi-backups/
```

Wiederherstellen: im Dashboard unter **Settings → Backups** ein Backup hochladen und „Restore“ wählen.

## App mit dem Server verbinden

Die App liest die Adresse beim Bauen aus `EXPO_PUBLIC_PB_URL`:

- **Web (GitHub Pages)**: Im Repo unter Settings → Secrets and variables → Actions → *Variables* `PB_URL` = `https://<deine-domain>` setzen.
- **Lokal / Handy-Builds**: `EXPO_PUBLIC_PB_URL=https://<deine-domain> npx expo start`

Ohne diese Variable läuft die App im Demo-Modus und speichert alles nur auf dem Gerät.
