/// <reference path="../pb_data/types.d.ts" />

/**
 * E-mail for "Passwort vergessen" (password reset), e.g. through Proton Mail (see README).
 *
 * - At every start the SMTP settings from server/.env (SMTP_HOST, SMTP_PORT, SMTP_USERNAME,
 *   SMTP_PASSWORD, MAIL_FROM, MAIL_FROM_NAME) are written into PocketBase's settings, so .env
 *   stays the one place to change them. Without SMTP_HOST, whatever is set in the dashboard stays.
 * - GET /api/schildi/mail: whether the app offers "Passwort vergessen" (mail on and WEB_APP_URL set)
 * - The reset mail for app accounts is written here, in German and English, with a link to the
 *   web app's reset page (WEB_APP_URL/reset-password). Mails to dashboard superusers keep
 *   PocketBase's own text and link.
 * - So is the mail PocketBase sends when an app account logs in from a new device or network.
 *   At most one such mail per account and minute: two logins at the same moment (e.g. a form
 *   sent twice) would otherwise each send one.
 * - PocketBase's own mails (e.g. to superusers) say "Acme" until an app name is set; at every
 *   start "SchildiApp" is set, unless a different name was chosen in the dashboard. With PB_DOMAIN
 *   set, the Application URL (used in those mails' links) becomes https://PB_DOMAIN.
 *
 * Note: PocketBase runs each handler in its own context, so everything it needs is defined inside.
 */
onBootstrap((e) => {
  e.next();
  const meta = e.app.settings().meta;
  const domain = ($os.getenv("PB_DOMAIN") || "").trim().replace(/^https?:\/\//, "").replace(/\/+$/, "");
  const appURL = domain ? `https://${domain}` : "";
  if (!meta.appName || meta.appName === "Acme" || (appURL && meta.appURL !== appURL)) {
    const settings = e.app.settings();
    if (!settings.meta.appName || settings.meta.appName === "Acme") settings.meta.appName = "SchildiApp";
    if (appURL) settings.meta.appURL = appURL;
    e.app.save(settings);
  }
  const host = ($os.getenv("SMTP_HOST") || "").trim();
  if (!host) return;
  const port = parseInt(($os.getenv("SMTP_PORT") || "587").trim(), 10) || 587;
  const username = ($os.getenv("SMTP_USERNAME") || "").trim();
  const settings = e.app.settings();
  settings.smtp.enabled = true;
  settings.smtp.host = host;
  settings.smtp.port = port;
  settings.smtp.username = username;
  settings.smtp.password = $os.getenv("SMTP_PASSWORD") || "";
  settings.smtp.authMethod = "PLAIN";
  // 465 is TLS from the start; 587 (Proton) upgrades the connection with STARTTLS
  settings.smtp.tls = port === 465;
  settings.meta.senderAddress = ($os.getenv("MAIL_FROM") || "").trim() || username;
  settings.meta.senderName = ($os.getenv("MAIL_FROM_NAME") || "").trim() || "SchildiApp";
  e.app.save(settings);
});

routerAdd("GET", "/api/schildi/mail", (e) => {
  const webApp = ($os.getenv("WEB_APP_URL") || "").trim();
  return e.json(200, { passwordReset: !!webApp && $app.settings().smtp.enabled });
});

onMailerRecordPasswordResetSend((e) => {
  const webApp = ($os.getenv("WEB_APP_URL") || "").trim().replace(/\/+$/, "");
  const token = String(e.meta.token || "");
  if (webApp && token) {
    const link = `${webApp}/reset-password?token=${encodeURIComponent(token)}`;
    const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
    const name = esc(e.record.getString("name") || "");
    e.message.subject = "SchildiApp: Passwort zurücksetzen / Reset your password";
    e.message.html =
      `<p>Hallo ${name},</p>` +
      `<p>jemand möchte das Passwort deines SchildiApp-Kontos zurücksetzen. Warst du das, lege hier ein neues fest (der Link gilt 30 Minuten):</p>` +
      `<p><a href="${esc(link)}">Neues Passwort festlegen</a></p>` +
      `<p>Warst du es nicht, ignoriere diese E-Mail einfach. Dein Passwort bleibt dann, wie es ist.</p>` +
      `<hr>` +
      `<p>Hi ${name},</p>` +
      `<p>someone asked to reset the password of your SchildiApp account. If that was you, set a new one here (the link works for 30 minutes):</p>` +
      `<p><a href="${esc(link)}">Set a new password</a></p>` +
      `<p>If it wasn't you, just ignore this e-mail. Your password stays as it is.</p>` +
      `<p>– SchildiApp</p>`;
    e.message.text = "";
  }
  e.next();
}, "users");

onMailerRecordAuthAlertSend((e) => {
  // One alert per account and minute. setFunc runs under the store's lock, so of two logins at
  // the same moment only one gets through. One small entry per account, kept in memory only.
  const now = Date.now();
  let send = false;
  $app.store().setFunc(`authAlert:${e.record.collection().name}:${e.record.id}`, (last) => {
    if (last && now - last < 60 * 1000) return last;
    send = true;
    return now;
  });
  // Not calling e.next() skips the mail; the login itself has already succeeded
  if (!send) return;

  const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const pad = (n) => (n < 10 ? `0${n}` : String(n));
  // German time (summer time from the last Sunday of March to the last Sunday of October, 01:00 UTC)
  const lastSunday = (year, month) => {
    const last = Date.UTC(year, month + 1, 0);
    return last - new Date(last).getUTCDay() * 86400000;
  };
  const germanTime = (ms) => {
    const year = new Date(ms).getUTCFullYear();
    const summer = ms >= lastSunday(year, 2) + 3600000 && ms < lastSunday(year, 9) + 3600000;
    const d = new Date(ms + (summer ? 2 : 1) * 3600000);
    return `${pad(d.getUTCDate())}.${pad(d.getUTCMonth() + 1)}.${d.getUTCFullYear()}, ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
  };

  // PocketBase passes "<date> - <IP> <user agent>"
  const info = String((e.meta && e.meta.info) || "");
  const m = info.match(/^(\S+ \S+) - (\S+)\s*(.*)$/);
  const ms = m ? Date.parse(m[1].replace(" ", "T")) : NaN;
  const when = isNaN(ms) ? germanTime(Date.now()) : germanTime(ms);
  const ip = m ? m[2] : "";
  const agent = m ? m[3] : info;
  const device = /okhttp/i.test(agent)
    ? { de: "der Android-App", en: "the Android app" }
    : /iPhone|iPad|CFNetwork|Darwin/i.test(agent) && !/Mozilla/i.test(agent)
      ? { de: "der iPhone-App", en: "the iPhone app" }
      : { de: "einem Browser", en: "a browser" };
  const name = esc(e.record.getString("name") || "");
  const where = ip ? ` (IP ${esc(ip)})` : "";

  e.message.subject = "SchildiApp: Neue Anmeldung / New login";
  e.message.html =
    `<p>Hallo ${name},</p>` +
    `<p>dein SchildiApp-Konto wurde gerade auf einem neuen Gerät oder in einem neuen Netz angemeldet: am ${esc(when)} Uhr mit ${device.de}${where}.</p>` +
    `<p>Warst du das, ist alles in Ordnung und du musst nichts tun.</p>` +
    `<p><strong>Warst du es nicht, ändere bitte sofort dein Passwort</strong> (in der App beim Anmelden über „Passwort vergessen?“). Damit werden alle anderen Geräte abgemeldet.</p>` +
    `<hr>` +
    `<p>Hi ${name},</p>` +
    `<p>someone just logged in to your SchildiApp account from a new device or network: on ${esc(when)} (German time) with ${device.en}${where}.</p>` +
    `<p>If that was you, everything is fine and there's nothing to do.</p>` +
    `<p><strong>If it wasn't you, please change your password right away</strong> (in the app on the login screen, via "Forgot your password?"). That logs out all other devices.</p>` +
    `<p>– SchildiApp</p>`;
  e.message.text = "";
  e.next();
}, "users");
