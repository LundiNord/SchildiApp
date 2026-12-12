/// <reference path="../pb_data/types.d.ts" />

/**
 * Matrix bridge (see pb_migrations/1765400000_init_schildi.js, pb_hooks/matrix_lib.js and the README).
 * Chats linked to a Matrix room (chats.matrixRoom, set in the dashboard) are mirrored both ways:
 * - App → Matrix: new messages, edits, deletions and reactions, each as the author's own Matrix
 *   user. Hooks that only run for API requests or skip records from Matrix, so nothing echoes back.
 * - Matrix → app: Synapse calls PUT /_matrix/app/v1/transactions/{txnId} with new events; messages,
 *   edits, reactions and the sender's own deletions are saved here.
 * A failing Matrix server never blocks the app: the message stays here and is only missing there.
 */

// --- Matrix → app (the appservice API Synapse calls, authenticated with hs_token) ---

routerAdd("PUT", "/_matrix/app/v1/transactions/{txnId}", (e) => {
  const lib = require(`${__hooks}/matrix_lib.js`);
  const cfg = lib.config();
  const given =
    String(e.request.header.get("Authorization") || "").replace(/^Bearer /, "") ||
    String(e.request.url.query().get("access_token") || "");
  if (!cfg || given !== cfg.hsToken) return e.json(403, { errcode: "M_FORBIDDEN", error: "Bad token" });

  const events = (e.requestInfo().body || {}).events || [];
  for (let i = 0; i < events.length; i++) {
    try {
      lib.handleEvent(cfg, events[i]);
    } catch (err) {
      // One bad event must not make Synapse resend the whole transaction forever
      console.log("matrix: skipped event", events[i] && events[i].event_id, err);
    }
  }
  return e.json(200, {});
});

routerAdd("POST", "/_matrix/app/v1/ping", (e) => {
  const lib = require(`${__hooks}/matrix_lib.js`);
  const cfg = lib.config();
  const given = String(e.request.header.get("Authorization") || "").replace(/^Bearer /, "");
  if (!cfg || given !== cfg.hsToken) return e.json(403, { errcode: "M_FORBIDDEN", error: "Bad token" });
  return e.json(200, {});
});

// Synapse asks before inviting an unknown user from our namespace: we create them ourselves
routerAdd("GET", "/_matrix/app/v1/users/{userId}", (e) => e.json(404, { errcode: "M_NOT_FOUND" }));
routerAdd("GET", "/_matrix/app/v1/rooms/{alias}", (e) => e.json(404, { errcode: "M_NOT_FOUND" }));

// --- Linking ---

onRecordValidate((e) => {
  if (e.record.getString("kind") === "direct" && e.record.getString("matrixRoom")) {
    throw new BadRequestError("Direktnachrichten werden nicht mit Matrix verbunden.");
  }
  e.next();
}, "chats");

// --- App → Matrix ---

onRecordAfterCreateSuccess((e) => {
  e.next();
  if (e.record.getString("matrixSender") || !e.record.getString("author")) return;
  try {
    const lib = require(`${__hooks}/matrix_lib.js`);
    const cfg = lib.config();
    if (!cfg) return;
    const room = lib.roomOf($app.findRecordById("chats", e.record.getString("chat")));
    if (!room) return;
    const eventId = lib.sendAs(cfg, e.record.getString("author"), e.record.getString("authorName"), room, "m.room.message", `msg-${e.record.id}`, {
      msgtype: "m.text",
      body: e.record.getString("text"),
    });
    // Straight into the table: no hooks, no realtime event, nothing for the app to reload
    if (eventId) {
      $app.db().newQuery("UPDATE messages SET matrixEvent = {:event} WHERE id = {:id}").bind({ event: eventId, id: e.record.id }).execute();
    }
  } catch (err) {
    console.log("matrix: message not sent:", err);
  }
}, "messages");

onRecordUpdateRequest((e) => {
  const changed = e.record.getString("text") !== e.record.original().getString("text");
  if (changed) e.record.set("edited", new DateTime());
  e.next();
  if (!changed || e.record.getString("matrixSender") || !e.record.getString("matrixEvent")) return;
  try {
    const lib = require(`${__hooks}/matrix_lib.js`);
    const cfg = lib.config();
    if (!cfg) return;
    const room = lib.roomOf($app.findRecordById("chats", e.record.getString("chat")));
    if (!room) return;
    const text = e.record.getString("text");
    lib.sendAs(cfg, e.record.getString("author"), e.record.getString("authorName"), room, "m.room.message", `edit-${e.record.id}-${Date.now()}`, {
      msgtype: "m.text",
      body: `* ${text}`,
      "m.new_content": { msgtype: "m.text", body: text },
      "m.relates_to": { rel_type: "m.replace", event_id: e.record.getString("matrixEvent") },
    });
  } catch (err) {
    console.log("matrix: edit not sent:", err);
  }
}, "messages");

onRecordAfterDeleteSuccess((e) => {
  e.next();
  // Messages from Matrix were deleted there (or stay there: we can't delete other people's)
  if (e.record.getString("matrixSender") || !e.record.getString("matrixEvent") || !e.record.getString("author")) return;
  try {
    const lib = require(`${__hooks}/matrix_lib.js`);
    const cfg = lib.config();
    if (!cfg) return;
    const room = lib.roomOf($app.findRecordById("chats", e.record.getString("chat")));
    if (room) lib.redactAs(cfg, e.record.getString("author"), room, e.record.getString("matrixEvent"), `del-${e.record.id}`);
  } catch (err) {
    console.log("matrix: deletion not sent:", err);
  }
}, "messages");

// Reacting from the app: only on messages in chats you can see, under your own name
onRecordCreateRequest((e) => {
  const auth = e.requestInfo().auth;
  if (auth && auth.isSuperuser()) return e.next();
  if (!auth) throw new ForbiddenError("Bitte melde dich an.");
  let chat;
  try {
    const message = $app.findRecordById("messages", e.record.getString("message"));
    chat = $app.findRecordById("chats", message.getString("chat"));
  } catch (_) {
    throw new BadRequestError("Diese Nachricht gibt es nicht.");
  }
  const kind = chat.getString("kind");
  if (kind !== "broadcast" && kind !== "open") {
    const members = chat.get("members");
    let member = false;
    for (let i = 0; i < (members ? members.length : 0); i++) if (String(members[i]) === auth.id) member = true;
    if (!member) throw new ForbiddenError("Du bist nicht in diesem Chat.");
  }
  e.record.set("senderName", auth.getString("name"));
  e.next();
}, "reactions");

onRecordAfterCreateSuccess((e) => {
  e.next();
  if (e.record.getString("matrixSender") || !e.record.getString("user")) return;
  try {
    const lib = require(`${__hooks}/matrix_lib.js`);
    const cfg = lib.config();
    if (!cfg) return;
    const message = $app.findRecordById("messages", e.record.getString("message"));
    const target = message.getString("matrixEvent");
    const room = lib.roomOf($app.findRecordById("chats", message.getString("chat")));
    if (!room || !target) return;
    const eventId = lib.sendAs(cfg, e.record.getString("user"), e.record.getString("senderName"), room, "m.reaction", `react-${e.record.id}`, {
      "m.relates_to": { rel_type: "m.annotation", event_id: target, key: e.record.getString("key") },
    });
    if (eventId) {
      $app.db().newQuery("UPDATE reactions SET matrixEvent = {:event} WHERE id = {:id}").bind({ event: eventId, id: e.record.id }).execute();
    }
  } catch (err) {
    console.log("matrix: reaction not sent:", err);
  }
}, "reactions");

onRecordAfterDeleteSuccess((e) => {
  e.next();
  if (e.record.getString("matrixSender") || !e.record.getString("matrixEvent") || !e.record.getString("user")) return;
  try {
    const lib = require(`${__hooks}/matrix_lib.js`);
    const cfg = lib.config();
    if (!cfg) return;
    const message = $app.findRecordById("messages", e.record.getString("message"));
    const room = lib.roomOf($app.findRecordById("chats", message.getString("chat")));
    if (room) lib.redactAs(cfg, e.record.getString("user"), room, e.record.getString("matrixEvent"), `unreact-${e.record.id}`);
  } catch (err) {
    // Also when the message itself was deleted: its reactions go with it in Matrix too
    console.log("matrix: reaction removal not sent:", err);
  }
}, "reactions");
