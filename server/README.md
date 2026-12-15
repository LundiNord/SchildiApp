# SchildiApp-Server (PocketBase)

Ein Docker-Container mit [PocketBase](https://pocketbase.io) (Datenbank, Login, Echtzeit für den Chat) hinter [Caddy](https://caddyserver.com) für HTTPS. Kostet nichts außer dem Server, auf dem es läuft.

## Was du brauchst

- Einen Server mit Docker und Docker Compose
- Eine (Sub-)Domain, die auf den Server zeigt, z. B. `api.studierlangsam.de`
- Entweder freie Ports 80 und 443 (dann übernimmt das mitgelieferte Caddy HTTPS) **oder** einen Reverse Proxy, der schon läuft (siehe [Mit eigenem Reverse Proxy](#mit-eigenem-reverse-proxy))

## Einrichten

```bash
git clone https://github.com/LundiNord/SchildiApp.git
cd SchildiApp/server
cp .env.example .env        # PB_DOMAIN, SIGNUP_CODE und TUTOR_SIGNUP_CODE setzen
mkdir -p pb_data && sudo chown 1000:1000 pb_data
docker compose pull
docker compose up -d
```

PocketBase läuft im Container nicht als root, sondern als Benutzer mit der ID 1000. Deshalb muss der Ordner `pb_data/` vor dem ersten Start ihm gehören. Legt erst Docker den Ordner an, gehört er root, und PocketBase bricht mit `unable to open database file (14)` ab. Dann nachträglich `sudo chown -R 1000:1000 pb_data` ausführen und neu starten. Das gilt auch für `docker-compose.proxy.yml` und für Backups, die du in `pb_data/` zurückspielst.

`docker compose pull` holt die fertigen Images von GitHub (`ghcr.io/lundinord/schildiapp-server` und `…/schildiapp-push`, für normale Server und ARM wie den Raspberry Pi). Gebaut werden sie bei jedem Push auf `main` von `.github/workflows/docker.yml`. Lieber selbst bauen, z. B. nach eigenen Änderungen: `docker compose up -d --build`.

Beim ersten Start legt PocketBase die Tabellen an und füllt den Wochenplan aus `pb_migrations/`.

`pb_migrations/` hat zwei Dateien: `1765400000_init_schildi.js` (Tabellen, Zugriffsregeln, Einstellungen) und `1765400100_seed_week_plan.js` (Wochenplan, Ticket-Angebote, Begrüßung). Spätere Änderungen am Schema kommen als neue Datei mit höherer Nummer dazu, damit Server, die schon laufen, sie auch bekommen. PocketBase merkt sich, welche Dateien es schon ausgeführt hat, und führt jede nur einmal aus.

Dann das Admin-Konto anlegen:

```bash
docker compose exec pocketbase /pb/pocketbase superuser upsert admin@example.org 'ein-langes-passwort' --dir=/pb/pb_data
```

Das Dashboard ist unter `https://<deine-domain>/_/` erreichbar.

### Im Dashboard einmal einstellen

1. **Settings → Application**: App-Name und App-URL setzt der Server beim Start selbst („SchildiApp“ und `https://` + `PB_DOMAIN` aus `.env`; die URL steht in Mails an Dashboard-Admins). Ein anderer App-Name im Dashboard bleibt erhalten. Rate Limits und Trusted Proxy sind schon eingestellt (siehe „Missbrauchsschutz“).
2. **Settings → Backups**: automatische Backups einschalten, z. B. täglich (`0 3 * * *`), 7 behalten.
3. Optional E-Mail für „Passwort vergessen“ einrichten (siehe „E-Mail“ unten).
4. **Jedes Semester: Collections → ophase**: im einzigen Eintrag bei `start` den Montag der O-Phase eintragen (`2027-04-12`). Ohne Datum gibt es keine Erinnerungen vor Programmpunkten (siehe „Push-Benachrichtigungen“).

### Mit eigenem Reverse Proxy

Läuft auf dem Server schon nginx, Traefik, Caddy o. Ä., nimm `docker-compose.proxy.yml`. Es startet nur PocketBase, erreichbar nur lokal unter `127.0.0.1:8090` (Port über `PB_PORT` in `.env` änderbar):

```bash
cp .env.example .env        # SIGNUP_CODE und TUTOR_SIGNUP_CODE setzen, PB_DOMAIN wird hier nicht gebraucht
docker compose -f docker-compose.proxy.yml pull
docker compose -f docker-compose.proxy.yml up -d
```

Alle weiteren `docker compose`-Befehle in dieser Anleitung dann ebenfalls mit `-f docker-compose.proxy.yml`.

Dein Proxy muss HTTPS übernehmen und für den Chat **Server-Sent Events** durchreichen (keine Pufferung, lange Timeouts). Anfragen dürfen bis zu 12 MB groß sein, sonst scheitert das Hochladen von Belegfotos (bei **Nginx Proxy Manager**: im Proxy Host unter *Advanced* `client_max_body_size 12m;` eintragen, falls dort kleiner gesetzt).

**nginx**

```nginx
server {
    listen 443 ssl http2;
    server_name api.example.org;
    # ssl_certificate ... / ssl_certificate_key ... wie bei deinen anderen Seiten

    client_max_body_size 1m;

    # Belegfotos der Auslagen (bis 10 MB, siehe pb_migrations/1765402000_expenses.js)
    location /api/collections/expenses/records {
        client_max_body_size 12m;
        proxy_pass http://127.0.0.1:8090;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    location / {
        proxy_pass http://127.0.0.1:8090;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header Connection "";
        # Realtime (SSE) für den Chat
        proxy_buffering off;
        proxy_cache off;
        proxy_read_timeout 360s;
    }
}
```

**Caddy** (eigene Installation)

```
api.example.org {
	reverse_proxy 127.0.0.1:8090 {
		flush_interval -1
	}
}
```

**Traefik** (Proxy läuft selbst in Docker): In `docker-compose.proxy.yml` den `ports`-Block entfernen, das `proxy`-Netzwerk einkommentieren (Name an dein Traefik-Netzwerk anpassen) und diese Labels beim Service `pocketbase` ergänzen:

```yaml
    labels:
      - traefik.enable=true
      - traefik.http.routers.schildi.rule=Host(`api.example.org`)
      - traefik.http.routers.schildi.entrypoints=websecure
      - traefik.http.routers.schildi.tls.certresolver=letsencrypt
      - traefik.http.services.schildi.loadbalancer.server.port=8090
```

Traefik reicht SSE ohne weitere Einstellungen durch.

**Wichtig:** Der Proxy muss `X-Forwarded-For` setzen (wie in den Beispielen oben), damit Missbrauchsschutz und Logs die echte IP sehen. PocketBase liest diesen Header automatisch (siehe „Missbrauchsschutz“). PocketBase darf dann nur über den Proxy erreichbar sein, sonst ließe sich die IP fälschen.

### Aktivierungscodes

Ein Konto kann nur erstellen, wer einen Aktivierungscode kennt. Der Server prüft ihn (`pb_hooks/signup_code.pb.js`), die App fragt ihn nur ab. Der Code legt die Rolle fest:

| Code in `.env` | Neues Konto wird | Weitergeben an |
|---|---|---|
| `SIGNUP_CODE` | Ersti | Erstis, z. B. bei der Begrüßung oder im Discord |
| `TUTOR_SIGNUP_CODE` | Tutor:in, sofort freigeschaltet | nur das Tutor:innen-Team, z. B. im internen Chat |

- Festlegen in `.env`, danach `docker compose up -d`.
- Ändern sperrt neue Registrierungen mit dem alten Code, bestehende Konten bleiben. Leer lassen schließt die jeweilige Registrierung.
- Der Tutor-Code muss sich vom Ersti-Code unterscheiden, sonst wird er ignoriert (dann wird niemand automatisch Tutor:in).
- Wer den Tutor-Code kennt, sieht Tickets und Konten aller Erstis. Also lang und zufällig wählen (z. B. `openssl rand -base64 12`) und nach der Tutor:innen-Registrierung am besten wieder leeren.
- Admins können im Dashboard weiterhin Konten ohne Code anlegen.
- QR-Codes: Admins finden in der App unter **Mehr → QR-Codes zum Registrieren** je einen QR-Code für beide Codes. Scannen öffnet „Neues Konto“ mit ausgefülltem Code (Link `WEB_APP_URL/login?code=…`, ohne `WEB_APP_URL` nur die installierte App). In der App lässt er sich beim Registrieren auch mit „Code per QR-Code scannen“ einlesen. Die Codes gibt der Server nur an Admins heraus (`GET /api/schildi/signup-codes`).

### Tutor:innen freischalten

Am einfachsten registrieren sich Tutor:innen mit dem `TUTOR_SIGNUP_CODE`, dann ist nichts weiter zu tun.

Ohne Tutor-Code (oder wenn sich jemand mit dem Ersti-Code registriert hat): im Dashboard unter **Collections → users** beim Konto das Feld `role` auf `tutor` setzen. In der App auf „Erneut prüfen“ tippen.

Über die App oder die API kann niemand seine Rolle nachträglich ändern; das können nur Superuser im Dashboard.

### Admins

Admins sind Tutor:innen mit Zusatzrechten:

- Nur sie legen Ticket-Angebote an, ändern Preise und löschen Angebote (samt Tickets).
- Sie räumen in der App unter **Mehr → Konten verwalten** Registrierungen auf: Sie löschen Ersti- und Tutor-Konten samt Tickets, Nachrichten und Angaben. Andere Admins löschen sie nicht, das geht nur im Dashboard.
- Nur sie bestätigen PayPal-Zahlungen (siehe „PayPal für Tickets“).
- Nur sie sehen die Angaben der Erstis für die Planung (Alkohol, Essen, Notiz), einzeln und als Summen.

Alles andere dürfen sie wie Tutor:innen.

Zum Admin wird man nur im Dashboard: unter **Collections → users** beim Konto `role` auf `admin` setzen, dann in der App neu anmelden. Kein Registrierungscode führt zur Admin-Rolle.

### PayPal für Tickets

Optional können Erstis Tickets per PayPal („Freunde und Familie“) bezahlen, ohne PayPal-API oder Gebühren:

1. In `.env` `PAYPAL_LINK` auf euren PayPal.Me-Link setzen (z. B. `https://paypal.me/name`), dann `docker compose up -d`.
2. Erstis sehen unter **Tickets** bei jedem Angebot mit Preis „Mit PayPal zahlen“. Das reserviert ein Ticket und zeigt den Betrag, den Link und den Ticket-Code, den sie bei PayPal als Notiz angeben.
3. Ist das Geld da, sucht ein Admin beim Angebot nach dem Code aus der PayPal-Notiz und tippt „PayPal erhalten“. Andere Tutor:innen sehen die offenen PayPal-Reservierungen, können sie aber nicht als per PayPal bezahlt markieren (bar oder Karte geht weiterhin).
4. Eine unbezahlte PayPal-Reservierung hält ihren Platz 4 Stunden. Eine Stunde vorher bekommt der Ersti eine Push-Erinnerung (wenn Push an ist), danach löscht der Server die Reservierung. Prüft PayPal also regelmäßig: Kommt Geld für eine schon gelöschte Reservierung, tragt das Ticket von Hand ein.

Bei PayPal.Me-Links füllt die App den Betrag schon aus. Leer lassen schaltet den Button ab; bestehende Reservierungen bleiben.

## Wer darf was

| Daten | Ohne Login | Erstis | Tutor:innen | Admins |
|---|---|---|---|---|
| Wochenplan, Neuigkeiten | lesen | lesen | alles | alles |
| Ticket-Angebote | lesen | lesen | lesen, Platzzahl ändern | alles, auch anlegen, Preise ändern, löschen |
| Tickets | – | nur die eigenen lesen; mit PayPal reservieren und unbezahlt wieder stornieren | alles außer PayPal-Zahlungen bestätigen | alles |
| Chat | – | lesen, schreiben, eigene bearbeiten und löschen, reagieren | alles, auch moderieren | alles, auch moderieren |
| Umfragen im Chat | – | abstimmen, eigene Stimme ändern | auch starten, eigene schließen und löschen | auch starten, alle schließen und löschen |
| Stimmen einzelner Personen | – | nur die eigene | nur die eigene | nur die eigene |
| Angaben für die Planung (Alkohol, Essen, Notiz) | – | nur die eigenen, lesen und ändern | – | alle lesen |
| Aufgaben, Konten anderer | – | – | lesen (Aufgaben auch bearbeiten) | lesen (Aufgaben auch bearbeiten), Ersti- und Tutor-Konten löschen |

Festgelegt in `pb_migrations/1765400000_init_schildi.js`. Was sich als Regel nicht ausdrücken lässt, prüfen die Hooks in `pb_hooks/`: Umfragen zum Beispiel zählt der Server selbst aus (`polls.pb.js`), damit niemand fremde Stimmen lesen oder die Summen fälschen kann.

## Sicherheit

- Von außen ist nur der Reverse Proxy erreichbar (HTTPS). PocketBase selbst hat keinen öffentlichen Port (bei `docker-compose.proxy.yml` nur `127.0.0.1`).
- Starkes Admin-Passwort, und das Dashboard (`/_/`) nur selbst benutzen.
- Updates: `git pull` (für Compose-Dateien und Anleitung), dann `docker compose pull && docker compose up -d`. Das holt auch das neueste Caddy. Wer mit `SCHILDI_VERSION` in `.env` eine Version festgelegt hat, erhöht sie vorher. Beim Selberbauen stattdessen `PB_VERSION` in `.env` erhöhen und `docker compose up -d --build`.
- Konten gibt es nur mit Aktivierungscode (siehe oben). Wird ein Code öffentlich, einfach in `.env` ändern. Beim Tutor-Code sofort, und im Dashboard prüfen, wer sich damit als Tutor:in registriert hat.

### Missbrauchsschutz

Ist ab dem ersten Start eingeschaltet, nichts einzurichten:

| Schutz | Grenze | Wo |
|---|---|---|
| Passwort raten | nach 10 falschen Passwörtern für denselben Login 15 Minuten gesperrt, von jeder IP aus; gilt auch fürs Dashboard | `pb_hooks/abuse.pb.js` |
| Aktivierungscode raten | nach 30 falschen Codes von einer IP 15 Minuten keine Registrierung von dort | `pb_hooks/signup_code.pb.js` |
| Anfragen pro IP | z. B. 60 Anmeldungen und 60 Registrierungen pro Minute, 5 Passwort-Mails, 120 Chatnachrichten, insgesamt 1200 Anfragen | PocketBase-Rate-Limits, `pb_migrations/1765400000_init_schildi.js` |

- Die Grenzen pro IP sind absichtlich großzügig: Bei der Begrüßung teilt sich oft ein ganzer Hörsaal eine IP (Uni-WLAN), und alle registrieren sich gleichzeitig. Gegen Raten helfen deshalb die Zähler für *falsche* Versuche; richtige Codes und Passwörter zählen nicht.
- Ändern lassen sich die Grenzen pro IP im Dashboard unter **Settings → Application → Rate limits**. Die Sperren für falsche Versuche stehen in den beiden Hook-Dateien.
- Die Zähler liegen nur im Arbeitsspeicher. Ein Neustart (`docker compose restart pocketbase`) hebt alle Sperren sofort auf, z. B. wenn sich jemand beim Dashboard ausgesperrt hat.
- 30 Versuche pro Viertelstunde bremsen das Raten stark, verhindern es aber nicht ganz. Den Ersti-Code deshalb nicht zu einfach wählen (lieber `schildi-nebel-42` als `schildi`), den Tutor-Code lang und zufällig.

## Datenschutz

Die App hat eine Datenschutzerklärung (in der App unter „Datenschutzerklärung“, Text in `src/data/privacy.ts`). **Vor dem Start die Platzhalter in `PRIVACY_CONTACT` ausfüllen** (verantwortliche Person, Adresse, E-Mail, Server-Domain, Löschfrist). Der Text ist eine Vorlage, keine Rechtsberatung. Lass ihn im Zweifel von der Fachschaft gegenlesen.

Damit die Erklärung stimmt, im Dashboard unter **Settings → Logs** die Aufbewahrung kurz halten (z. B. 5 Tage) und die Löschfrist unten einhalten.

Gespeichert werden nur: Name und E-Mail der Konten, Tickets (Name, bezahlt ja/nein, bei wem bar bezahlt, ob per PayPal), Chatnachrichten und Reaktionen (bei verbundenen Chats auch die von Leuten aus Discord/Signal, mit ihrem Namen und ihrer Matrix-ID), Umfragen samt Stimmen, die freiwilligen Angaben der Erstis für die Planung (Collection `preferences`) und, wer Benachrichtigungen eingeschaltet hat, die Push-Anmeldung des Browsers bzw. das Firebase-Token oder die UnifiedPush-Adresse der Android-App (Collection `push_subscriptions`). Weil das personenbezogene Daten sind:

- In der App bzw. auf der Website kurz erklären, was gespeichert wird und wofür.
- **Nach der O-Phase löschen**: im Dashboard die Collections `messages`, `reactions`, `polls`, `preferences` und `push_subscriptions` leeren und Ersti-Konten entfernen (Collection `users`, Filter `role = "ersti"`; mit den Konten verschwinden auch ihre Stimmen, Angaben und unbezahlten Tickets). Die Collection `tickets` **nicht** leeren: Bezahlte Tickets sind die Kassenunterlagen der Fachschaft (Betrag, Zeitpunkt, bar/Karte/PayPal, wer kassiert hat). Beim Löschen eines Kontos bleiben sie ohne Namen erhalten (`server/pb_hooks/tickets.pb.js`). Übrig bleiben danach nur noch die Namen von Leuten ohne App: unbezahlte Tickets mit Filter `paid = false` löschen und bei bezahlten mit Filter `user = ""` den Namen durch „Gelöscht“ ersetzen. Angebote mit bezahlten Tickets lassen sich nicht löschen.
- Backups mit denselben Daten ebenfalls nach einer Frist löschen.

## E-Mail (Passwort vergessen)

Ohne Mail-Einstellungen gibt es in der App keinen Link „Passwort vergessen?“; dann setzt ein Admin im Dashboard ein neues Passwort (**Collections → users** → Konto → Passwort). Mit Mail schickt der Server einen Link (30 Minuten gültig, nur einmal nutzbar) auf die Seite `/reset-password` der Web-App. Die Mail ist deutsch und englisch (`pb_hooks/mail.pb.js`).

Mit **Proton Mail** (braucht einen bezahlten Tarif mit eigener Domain; eine `@proton.me`-Adresse geht nicht):

1. In Proton unter **Settings → All settings → IMAP/SMTP → SMTP tokens** auf **Generate token** klicken, als Adresse eine der eigenen Domain wählen (z. B. `app@example.org`). Benutzername und Token sofort kopieren, der Token wird nur einmal angezeigt.
2. In `server/.env`:
   ```
   SMTP_HOST=smtp.protonmail.ch
   SMTP_PORT=587
   SMTP_USERNAME=app@example.org
   SMTP_PASSWORD=<der SMTP-Token>
   WEB_APP_URL=https://schildi.nyxnord.de
   ```
3. `docker compose up -d`. Die Werte werden bei jedem Start in die PocketBase-Einstellungen geschrieben; Änderungen im Dashboard unter **Mail settings** überschreibt also der nächste Start. Testen: dort **Send test email**, dann in der App „Passwort vergessen?“.

- Damit die Mails nicht im Spam landen, für die Domain SPF, DKIM und DMARC so einrichten, wie Proton es unter **Settings → Domain names** zeigt.
- Andere Anbieter gehen genauso (SMTP-Server, Port 587 mit STARTTLS oder 465 mit TLS).
- Jede Mail liegt danach als Kopie im Ordner „Gesendet“ des Postfachs (mit Name und Link). Ab und zu leeren; der Link ist nach 30 Minuten ohnehin wertlos.
- Pro Konto schickt PocketBase höchstens alle paar Minuten eine Mail, pro IP 5 pro Minute (siehe „Missbrauchsschutz“). Ob es zu einer Adresse ein Konto gibt, verrät die App nicht.

## Push-Benachrichtigungen

Die Web-App kann bei neuen Chatnachrichten eine Benachrichtigung schicken (Chrome, Edge, Firefox, Safari am Mac; auf iPhone und iPad ab iOS 16.4, wenn die Web-App über „Zum Home-Bildschirm“ installiert ist). Jede Person schaltet das in der App unter „Hilfe“ bzw. „Mehr“ selbst ein. Bei „Infos“, Gruppen und Direktnachrichten gibt es eine Benachrichtigung, bei „Alle“ nur, wer das extra anhakt. Dazu kommen, jeweils einzeln abschaltbar:

- **Neuigkeiten**: bei jeder neuen Neuigkeit (nicht beim Bearbeiten oder Anheften), an alle außer der Person, die sie gepostet hat.
- **Erinnerungen**: 30 Minuten vor jedem Programmpunkt mit Startzeit, einmal pro Programmpunkt. Der Server prüft das jede Minute (`pb_hooks/reminders.pb.js`). Dafür braucht er das Datum des O-Phasen-Montags in der Collection `ophase` (siehe „Im Dashboard einmal einstellen“); die Uhrzeiten im Wochenplan gelten als deutsche Zeit, Sommer- und Winterzeit inklusive.
- **Standort**: wenn eine Tutor:in anfängt, ihren Standort zu teilen (nicht bei jeder neuen Position), an alle außer ihr selbst. Antippen öffnet die Karte. Pro Tutor:in höchstens alle 30 Minuten, auch wenn sie zwischendurch aufhört und neu startet (`pb_hooks/live.pb.js`).

Web Push braucht Verschlüsselung, die PocketBase nicht kann. Das macht der kleine Container `push` (Ordner `push/`, Node mit der Bibliothek `web-push`), der neben PocketBase läuft und nur im internen Docker-Netz erreichbar ist. Einen fremden Push-Anbieter brauchst du nicht. Zugestellt wird aber immer über den Push-Dienst des jeweiligen Browsers (Google, Apple, Mozilla); der Inhalt ist dabei Ende-zu-Ende verschlüsselt.

Einrichten (einmal):

```bash
docker compose pull push
docker compose run --rm push node keys.mjs     # gibt VAPID_PUBLIC_KEY=… und VAPID_PRIVATE_KEY=… aus
openssl rand -hex 32                           # für PUSH_SECRET
```

Beide Schlüssel, `PUSH_SECRET` und `VAPID_SUBJECT` (Kontakt-Adresse als `mailto:`- oder `https:`-Link) in `.env` eintragen, dann `docker compose up -d`. Mit `docker-compose.proxy.yml` genauso, jeweils mit `-f docker-compose.proxy.yml`.

- Die Schlüssel nicht mehr ändern: Sonst müssen alle Benachrichtigungen neu einschalten. Den privaten Schlüssel und `PUSH_SECRET` geheim halten.
- Ohne Schlüssel beendet sich der `push`-Container gleich wieder, und in der App steht, dass Benachrichtigungen nicht eingerichtet sind.
- Abgelaufene Anmeldungen (z. B. Browser-Daten gelöscht) meldet der Container an PocketBase, die sie dann löscht.
- Auf dem iPhone gibt es Benachrichtigungen nur in der Web-App (vom Home-Bildschirm), nicht im nativen iOS-Build.
- Nach der O-Phase die Collection `push_subscriptions` mit leeren (oder sie verschwindet mit den Ersti-Konten).

### Android-App (Firebase Cloud Messaging)

Die native Android-App bekommt Benachrichtigungen über Firebase Cloud Messaging (FCM). Gesendet wird direkt vom `push`-Container mit deinem eigenen Firebase-Konto, ohne Expo oder anderen Anbieter dazwischen. FCM ist kostenlos. Anders als bei Web Push sieht Google hier den Text der Benachrichtigung (nur auf dem Weg verschlüsselt); das steht so auch in der Datenschutzerklärung.

Einrichten (einmal):

1. In der [Firebase-Konsole](https://console.firebase.google.com/) ein Projekt anlegen (Google Analytics brauchst du nicht).
2. Dort eine **Android-App** hinzufügen, Paketname `de.nyxnord.schildi` (wie `android.package` in `app.json`). `google-services.json` herunterladen und ins Hauptverzeichnis des Repos legen (neben `app.json`). Die Datei ist in `.gitignore` und wird nicht eingecheckt. Bei EAS Build stattdessen als Datei-Variable `GOOGLE_SERVICES_JSON` anlegen: `npx eas-cli@latest env:create --name GOOGLE_SERVICES_JSON --type file --value ./google-services.json --visibility secret`.
3. Unter **Projekteinstellungen → Dienstkonten → Neuen privaten Schlüssel generieren** die JSON-Datei des Dienstkontos herunterladen. Sie auf dem Server in eine Zeile umwandeln und in `.env` als `FCM_SERVICE_ACCOUNT=` eintragen:

   ```bash
   base64 -w0 schildi-firebase-adminsdk-xxxx.json
   ```

   `PUSH_SECRET` muss auch gesetzt sein (siehe oben). VAPID-Schlüssel brauchst du dafür nicht, wenn du nur Android willst.
4. `docker compose up -d`. Im Log von `push` steht dann `android on (Firebase project …)`.
5. Die App neu bauen (`npx expo run:android` oder `eas build -p android`). **Expo Go reicht nicht**: Dort kommen keine Benachrichtigungen an, die App zeigt dann „Hier gibt es keine Benachrichtigungen“.

Hinweise:

- Die Schlüsseldatei des Dienstkontos ist geheim: Wer sie hat, kann an alle installierten Apps Benachrichtigungen schicken. Nicht ins Repo legen, nach dem Eintragen in `.env` löschen. `google-services.json` dagegen steckt sowieso in jeder App und ist nicht geheim.
- Steht im Log von `push` „Google refused …“ oder kommt nichts an: In der Google-Cloud-Konsole des Projekts muss die „Firebase Cloud Messaging API“ aktiviert sein (bei neuen Projekten ist sie das).
- Deinstallierte Apps meldet Firebase als ungültig; der Container lässt PocketBase diese Einträge löschen.
- Android 13 und neuer fragt beim Einschalten nach der Erlaubnis. Wer das zweimal ablehnt, muss es in den Android-Einstellungen erlauben.

### Android ohne Google (UnifiedPush)

Handys ohne Google Play (z. B. mit GrapheneOS oder /e/OS) bekommen Benachrichtigungen über [UnifiedPush](https://unifiedpush.org). Dafür installiert man eine Verteiler-App wie [ntfy](https://ntfy.sh); die SchildiApp zeigt dann unter „Benachrichtigungen“ zusätzlich „Über ntfy einschalten“. Einzurichten gibt es auf dem Server nichts: Es reicht, dass der `push`-Container läuft (`PUSH_SECRET` gesetzt), auch ganz ohne VAPID-Schlüssel und Firebase. Im Log steht dann `unifiedpush on`.

- Gesendet wird per Web Push an die Adresse, die die Verteiler-App vergibt (z. B. `https://ntfy.sh/up…`). Der Inhalt ist Ende-zu-Ende verschlüsselt wie im Browser; ist ein VAPID-Schlüssel gesetzt, signiert der Container damit.
- Diese Adressen können auf jedem Server liegen. Damit niemand den Container interne Adressen aufrufen lässt, verbindet er sich nur mit öffentlichen IP-Adressen (`push/safe-agent.mjs`): private Netze, Docker-Netze, localhost und Link-local werden nach der DNS-Auflösung abgelehnt.
- In `push_subscriptions` stehen diese Einträge als `up:https://…`.

## Matrix (Discord und Signal)

Chats der App lassen sich mit Räumen auf einem eigenen Matrix-Server (Synapse) verbinden, und über dessen Bridges mit Discord und Signal. PocketBase ist dafür selbst ein Matrix-Appservice; es braucht keinen zusätzlichen Container. Übertragen werden in beide Richtungen: Nachrichten, Bearbeitungen, Löschungen und Reaktionen. Jede Person aus der App schreibt in Matrix als eigener Nutzer (`@schildi_<id>:<server>`) mit ihrem Namen; Leute aus Discord oder Signal erscheinen in der App als z. B. „Anna (Discord)“. Bilder und Dateien kommen nur als kurzer Hinweis an („[Bild] name.jpg“), Umfragen gar nicht.

Einrichten (einmal):

1. `matrix-registration.example.yaml` nach Synapse kopieren (z. B. als `schildiapp-registration.yaml`), zwei Tokens erzeugen (`openssl rand -hex 32`), `url` und den Servernamen im `regex` anpassen. In `homeserver.yaml` unter `app_service_config_files` eintragen und Synapse neu starten.
2. Dieselben Werte in `.env` eintragen: `MATRIX_URL` (wie PocketBase Synapse erreicht), `MATRIX_SERVER_NAME`, `MATRIX_AS_TOKEN`, `MATRIX_HS_TOKEN`. Dann `docker compose up -d`.
3. Synapse muss PocketBase unter `url` erreichen. Laufen beide in verschiedenen Docker-Compose-Projekten, entweder ein gemeinsames Docker-Netz anlegen oder die öffentliche Adresse nehmen (`https://<deine-domain>`; der Pfad `/_matrix/app/` ist durch das `hs_token` geschützt).

Einen Chat verbinden:

1. Den Raum in Matrix anlegen bzw. den Portal-Raum der Bridge nehmen (Discord-Kanal, Signal-Gruppe). **Der Raum darf nicht verschlüsselt sein**: verschlüsselte Nachrichten kann PocketBase nicht lesen.
2. Den Bot `@schildi:<server>` in den Raum einladen; er tritt von selbst bei. Er lädt die App-Nutzer:innen beim ersten Schreiben ein. Bei Räumen, in denen nur Moderator:innen einladen dürfen, dem Bot Power-Level 50 geben.
3. Im Dashboard bei `chats` im gewünschten Chat das Feld `matrixRoom` auf die Raum-ID setzen (`!abc…:<server>`, in Element unter Raumeinstellungen → Erweitert).
4. Die Bridges müssen im **Relay-Modus** laufen, sonst landen Nachrichten von Matrix-Nutzer:innen ohne eigenes Discord-/Signal-Konto nicht drüben.

Gut zu wissen:

- Direktnachrichten lassen sich nicht verbinden. Private Gruppen nur, wenn alle Mitglieder einverstanden sind: ihre Nachrichten landen dann bei Discord bzw. Signal.
- Aus Discord/Signal löschen kann man nur die eigenen Nachrichten; löschen Moderator:innen drüben etwas, bleibt es in der App. Umgekehrt nimmt die App beim Löschen auch die Nachricht in Matrix zurück.
- Ist Synapse nicht erreichbar, kommt die Nachricht trotzdem in der App an und fehlt nur drüben. Sie wird nicht nachgeschickt.
- Die App hat noch keine Oberfläche für Reaktionen und Bearbeitungen; sie stehen in den Collections `reactions` bzw. im Feld `edited` der Nachrichten. Über die API können Nutzer:innen schon reagieren und den Text eigener Nachrichten ändern.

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

Ohne diese Variable funktioniert die App nicht, sie zeigt dann nur einen Hinweis.
