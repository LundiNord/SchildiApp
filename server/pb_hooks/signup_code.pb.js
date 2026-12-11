/// <reference path="../pb_data/types.d.ts" />

/**
 * New accounts need the activation codeword (SIGNUP_CODE in server/.env).
 * Admins creating accounts in the dashboard are not affected.
 * If SIGNUP_CODE is not set, sign-up through the app is closed entirely.
 *
 * Note: PocketBase runs each handler in its own context, so everything it needs is defined inside.
 */
onRecordCreateRequest((e) => {
  const info = e.requestInfo();
  const isSuperuser = !!(info.auth && info.auth.isSuperuser());

  if (!isSuperuser) {
    const expected = ($os.getenv("SIGNUP_CODE") || "").trim();
    const given = String((info.body && info.body.activationCode) || "").trim();

    if (!expected || given !== expected) {
      throw new BadRequestError("Der Aktivierungscode stimmt nicht.", {
        activationCode: { code: "invalid_activation_code", message: "Der Aktivierungscode stimmt nicht." },
      });
    }

    // New accounts are always Erstis; only admins grant the tutor role
    e.record.set("role", "ersti");
  }

  e.next();
}, "users");
