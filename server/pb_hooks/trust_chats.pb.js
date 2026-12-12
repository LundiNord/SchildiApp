/// <reference path="../pb_data/types.d.ts" />

/**
 * "Vertrauensperson" chats (kind "trust", see pb_migrations/1765401900_trust_chats.js): an Ersti
 * writes confidentially to the admins. Members are always the Ersti plus every admin; tutors are
 * not in it. Each handler runs in its own context, so the helpers are required inside.
 */

onRecordCreateRequest((e) => {
  if (e.record.getString("kind") !== "trust") return e.next();
  const auth = e.requestInfo().auth;
  if (auth && auth.isSuperuser()) return e.next();
  if (!auth) throw new ForbiddenError("Bitte melde dich an.");
  if (auth.getString("role") !== "ersti") {
    throw new ForbiddenError("Den Chat mit der Vertrauensperson gibt es nur für Erstis.");
  }
  if ($app.findRecordsByFilter("chats", "kind = 'trust' && createdBy = {:me}", "", 1, 0, { me: auth.id }).length > 0) {
    throw new BadRequestError("Deinen Chat mit der Vertrauensperson gibt es schon.");
  }
  const admins = $app.findRecordsByFilter("users", "role = 'admin'", "", 0, 0);
  e.record.set("name", "Vertrauensperson");
  e.record.set("createdBy", auth.id);
  e.record.set("members", [auth.id].concat(admins.map((a) => a.id)));
  e.record.set("matrixRoom", "");
  e.next();
}, "chats");

// Never bridged: the chat is confidential (pb_hooks/matrix.pb.js only refuses direct chats)
onRecordValidate((e) => {
  if (e.record.getString("kind") === "trust" && e.record.getString("matrixRoom")) {
    throw new BadRequestError("Chats mit der Vertrauensperson werden nicht mit Matrix verbunden.");
  }
  e.next();
}, "chats");

// Someone becomes admin (sign-up with a role, or a role change in the dashboard): add them
// everywhere; someone stops being admin: take them out.
onRecordAfterCreateSuccess((e) => {
  e.next();
  if (e.record.getString("role") === "admin") require(`${__hooks}/trust_lib.js`).syncAdmin(e.record.id, true);
}, "users");

onRecordAfterUpdateSuccess((e) => {
  e.next();
  const was = e.record.original().getString("role") === "admin";
  const is = e.record.getString("role") === "admin";
  if (was !== is) require(`${__hooks}/trust_lib.js`).syncAdmin(e.record.id, is);
}, "users");

// The chat belongs to the Ersti: it goes with their account (messages go with the chat)
onRecordDelete((e) => {
  for (const chat of $app.findRecordsByFilter("chats", "kind = 'trust' && createdBy = {:id}", "", 0, 0, { id: e.record.id })) {
    $app.delete(chat);
  }
  e.next();
}, "users");
