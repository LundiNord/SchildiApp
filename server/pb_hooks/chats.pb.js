/// <reference path="../pb_data/types.d.ts" />

/**
 * Chat checks the API rules can't express (see pb_migrations/1765400000_init_schildi.js):
 * - Creating a chat: you are a member. A direct chat has exactly two members; only one per pair.
 * - Reaching someone (starting a direct chat with them, adding them to a group) works if they are a
 *   tutor/admin, you are, you already share a chat, or you scanned their QR code in person: the
 *   request then carries their secret code as `qrCodes: { [userId]: code }` (not stored).
 * - Changing a group: only its creator renames it or changes members; others may only leave.
 * - Writing a message: only members write in groups and direct chats, only tutors/admins in "Infos".
 * Superusers (dashboard) skip all of this.
 *
 * Note: PocketBase runs each handler in its own context, so everything it needs is defined inside.
 */

// Every account gets the secret code for its personal QR code (pb_migrations/1765400000_init_schildi.js)
onRecordCreate((e) => {
  e.record.set("qrCode", $security.randomString(16));
  e.next();
}, "users");

// The code is a hidden field (pb_migrations/1765402300_qr_code_private.js): only its owner (for
// their QR code) and tutors/admins (ticket check at the door) get it
onRecordEnrich((e) => {
  const auth = e.requestInfo && e.requestInfo.auth;
  if (auth && (auth.id === e.record.id || auth.getString("role") === "tutor" || auth.getString("role") === "admin")) {
    e.record.unhide("qrCode");
  }
  e.next();
}, "users");

onRecordCreateRequest((e) => {
  const auth = e.requestInfo().auth;
  if (auth && auth.isSuperuser()) return e.next();
  if (!auth) throw new ForbiddenError("Bitte melde dich an.");

  const ids = (value) => {
    const out = [];
    for (let i = 0; i < (value ? value.length : 0); i++) out.push(String(value[i]));
    return out;
  };
  const isStaff = (role) => role === "tutor" || role === "admin";
  // `members.id ?= a && members.id ?= b` would share one join and never match; ids are unique, so LIKE is safe
  const pair = "members ~ {:a} && members ~ {:b}";
  const qrCodes = (e.requestInfo().body || {}).qrCodes || {};
  const mayReach = (personId) => {
    let person;
    try {
      person = $app.findRecordById("users", personId);
    } catch (_) {
      throw new BadRequestError("Diese Person gibt es nicht.");
    }
    if (isStaff(auth.getString("role")) || isStaff(person.getString("role"))) return true;
    if ($app.findRecordsByFilter("chats", pair, "", 1, 0, { a: auth.id, b: personId }).length > 0) return true;
    const code = person.getString("qrCode");
    return !!code && String(qrCodes[personId] || "") === code;
  };

  const kind = e.record.getString("kind");
  const members = ids(e.record.get("members"));
  if (members.indexOf(auth.id) === -1) throw new BadRequestError("Du musst selbst Mitglied sein.");
  const others = members.filter((id) => id !== auth.id);

  if (kind === "direct") {
    if (members.length !== 2 || others.length !== 1) {
      throw new BadRequestError("Eine Direktnachricht hat genau zwei Personen.");
    }
    const params = { a: auth.id, b: others[0] };
    if ($app.findRecordsByFilter("chats", `kind = 'direct' && ${pair}`, "", 1, 0, params).length > 0) {
      throw new BadRequestError("Diese Direktnachricht gibt es schon.");
    }
    e.record.set("name", "");
  }

  for (const personId of others) {
    if (!mayReach(personId)) {
      throw new ForbiddenError(
        "Scanne erst den QR-Code dieser Person, oder schreib Tutor:innen und Leuten aus deinen Chats.",
      );
    }
  }

  e.next();
}, "chats");

onRecordUpdateRequest((e) => {
  const auth = e.requestInfo().auth;
  if (auth && auth.isSuperuser()) return e.next();

  const ids = (value) => {
    const out = [];
    for (let i = 0; i < (value ? value.length : 0); i++) out.push(String(value[i]));
    return out;
  };
  const isStaff = (role) => role === "tutor" || role === "admin";

  const before = e.record.original();
  if (
    e.record.getString("kind") !== before.getString("kind") ||
    e.record.getString("createdBy") !== before.getString("createdBy")
  ) {
    throw new BadRequestError("Art und Ersteller:in einer Gruppe bleiben gleich.");
  }

  const oldMembers = ids(before.get("members"));
  const newMembers = ids(e.record.get("members"));

  if (before.getString("createdBy") !== auth.id) {
    // Anyone else may only leave: same name, same members minus themselves
    const expected = oldMembers.filter((id) => id !== auth.id);
    const onlyLeaving =
      e.record.getString("name") === before.getString("name") &&
      newMembers.length === expected.length &&
      expected.every((id) => newMembers.indexOf(id) !== -1);
    if (!onlyLeaving) throw new ForbiddenError("Nur wer die Gruppe erstellt hat, kann sie bearbeiten.");
    return e.next();
  }

  // Same rule as when creating: new members must be reachable
  const qrCodes = (e.requestInfo().body || {}).qrCodes || {};
  for (const personId of newMembers) {
    if (oldMembers.indexOf(personId) !== -1 || personId === auth.id) continue;
    let person;
    try {
      person = $app.findRecordById("users", personId);
    } catch (_) {
      throw new BadRequestError("Diese Person gibt es nicht.");
    }
    const code = person.getString("qrCode");
    const reachable =
      isStaff(auth.getString("role")) ||
      isStaff(person.getString("role")) ||
      $app.findRecordsByFilter("chats", "members ~ {:a} && members ~ {:b}", "", 1, 0, { a: auth.id, b: personId })
        .length > 0 ||
      (!!code && String(qrCodes[personId] || "") === code);
    if (!reachable) {
      throw new ForbiddenError("Scanne erst den QR-Code dieser Person, um sie hinzuzufügen.");
    }
  }

  e.next();
}, "chats");

onRecordCreateRequest((e) => {
  const auth = e.requestInfo().auth;
  if (auth && auth.isSuperuser()) return e.next();
  if (!auth) throw new ForbiddenError("Bitte melde dich an.");

  let chat;
  try {
    chat = $app.findRecordById("chats", e.record.getString("chat"));
  } catch (_) {
    throw new BadRequestError("Diesen Chat gibt es nicht.");
  }

  const kind = chat.getString("kind");
  const role = auth.getString("role");
  if (kind === "broadcast" && role !== "tutor" && role !== "admin") {
    throw new ForbiddenError("Hier schreiben nur Tutor:innen.");
  }
  if (kind !== "broadcast" && kind !== "open") {
    const members = chat.get("members");
    let member = false;
    for (let i = 0; i < (members ? members.length : 0); i++) if (String(members[i]) === auth.id) member = true;
    if (!member) throw new ForbiddenError("Du bist nicht in diesem Chat.");
  }

  e.next();
}, "messages");
