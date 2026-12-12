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
 *
 * Note: PocketBase runs each handler in its own context, so everything it needs is defined inside.
 */
onBootstrap((e) => {
  e.next();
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
