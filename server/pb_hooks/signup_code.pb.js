/// <reference path="../pb_data/types.d.ts" />

/**
 * New accounts need an activation codeword (set in server/.env):
 * - SIGNUP_CODE: the account becomes an Ersti.
 * - TUTOR_SIGNUP_CODE: the account becomes a tutor right away, no admin needed.
 *   Ignored when empty or equal to SIGNUP_CODE, so nobody becomes a tutor by accident.
 * Admins creating accounts in the dashboard are not affected.
 * If neither code is set, sign-up through the app is closed entirely.
 *
 * Note: PocketBase runs each handler in its own context, so everything it needs is defined inside.
 */
onRecordCreateRequest((e) => {
  const info = e.requestInfo();
  const isSuperuser = !!(info.auth && info.auth.isSuperuser());

  if (!isSuperuser) {
    const erstiCode = ($os.getenv("SIGNUP_CODE") || "").trim();
    const tutorCode = ($os.getenv("TUTOR_SIGNUP_CODE") || "").trim();
    const given = String((info.body && info.body.activationCode) || "").trim();

    let role = "";
    if (given) {
      if (tutorCode && tutorCode !== erstiCode && given === tutorCode) role = "tutor";
      else if (erstiCode && given === erstiCode) role = "ersti";
    }

    if (!role) {
      throw new BadRequestError("Der Aktivierungscode stimmt nicht.", {
        activationCode: { code: "invalid_activation_code", message: "Der Aktivierungscode stimmt nicht." },
      });
    }

    // The code decides the role; a role sent by the client is never used
    e.record.set("role", role);
  }

  e.next();
}, "users");
