/// <reference path="../pb_data/types.d.ts" />

/**
 * New accounts need an activation codeword (set in server/.env):
 * - SIGNUP_CODE: the account becomes an Ersti.
 * - TUTOR_SIGNUP_CODE: the account becomes a tutor right away, no admin needed.
 *   Ignored when empty or equal to SIGNUP_CODE, so nobody becomes a tutor by accident.
 * Admins creating accounts in the dashboard are not affected.
 * If neither code is set, sign-up through the app is closed entirely.
 *
 * Guessing protection: after 30 wrong codes from one IP address, sign-up from there is refused
 * for 15 minutes. Correct codes don't count, so a full lecture hall sharing one address can
 * still sign up; the limit is high because people there mistype the code too.
 *
 * Note: PocketBase runs each handler in its own context, so everything it needs is defined inside.
 */
onRecordCreateRequest((e) => {
  const info = e.requestInfo();
  const isSuperuser = !!(info.auth && info.auth.isSuperuser());

  if (!isSuperuser) {
    const abuse = require(`${__hooks}/abuse_lib.js`);
    const WINDOW = 15 * 60 * 1000;
    const guessKey = `signup:${e.realIP()}`;
    if (abuse.failures(guessKey, WINDOW) >= 30) {
      throw new TooManyRequestsError("Zu viele falsche Aktivierungscodes. Bitte warte 15 Minuten.");
    }

    const erstiCode = ($os.getenv("SIGNUP_CODE") || "").trim();
    const tutorCode = ($os.getenv("TUTOR_SIGNUP_CODE") || "").trim();
    const given = String((info.body && info.body.activationCode) || "").trim();

    let role = "";
    if (given) {
      if (tutorCode && tutorCode !== erstiCode && given === tutorCode) role = "tutor";
      else if (erstiCode && given === erstiCode) role = "ersti";
    }

    if (!role) {
      abuse.fail(guessKey, WINDOW);
      throw new BadRequestError("Der Aktivierungscode stimmt nicht.", {
        activationCode: { code: "invalid_activation_code", message: "Der Aktivierungscode stimmt nicht." },
      });
    }

    // The code decides the role; a role sent by the client is never used
    e.record.set("role", role);
  }

  e.next();
}, "users");

/**
 * GET /api/schildi/signup-codes: the sign-up codes for the admins' QR codes in the app
 * (src/app/admin/signup-qr.tsx). Only for admins (and dashboard superusers). Empty when a code is
 * not set or not in use, like the check above. webAppUrl (WEB_APP_URL) lets the QR code open
 * the web app, so any phone camera can scan it.
 */
routerAdd(
  "GET",
  "/api/schildi/signup-codes",
  (e) => {
    const auth = e.auth;
    const isAdmin = !!auth && (auth.isSuperuser() || auth.getString("role") === "admin");
    if (!isAdmin) throw new ForbiddenError("Nur für Admins.");
    const erstiCode = ($os.getenv("SIGNUP_CODE") || "").trim();
    const tutorCode = ($os.getenv("TUTOR_SIGNUP_CODE") || "").trim();
    return e.json(200, {
      ersti: erstiCode,
      tutor: tutorCode && tutorCode !== erstiCode ? tutorCode : "",
      webAppUrl: ($os.getenv("WEB_APP_URL") || "").trim().replace(/\/+$/, ""),
    });
  },
  $apis.requireAuth(),
);
