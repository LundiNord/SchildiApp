/// <reference path="../pb_data/types.d.ts" />

/**
 * Helpers for pb_hooks/matrix.pb.js (loaded with require() inside handlers).
 *
 * PocketBase is a Matrix application service: it talks to Synapse with the appservice token and
 * acts as one Matrix user per app account ("@schildi_<id>:server", created on first use), so
 * messages show the person's name in Matrix and, through the bridges, on Discord and Signal.
 * Synapse sends what happens in linked rooms to /_matrix/app/v1/transactions (see matrix.pb.js).
 *
 * Settings (environment; without MATRIX_URL, MATRIX_SERVER_NAME and both tokens the bridge is off):
 * - MATRIX_URL: Synapse's client API as PocketBase reaches it, e.g. http://synapse:8008
 * - MATRIX_SERVER_NAME: the server name in user IDs, e.g. example.org
 * - MATRIX_AS_TOKEN / MATRIX_HS_TOKEN: as_token and hs_token from the registration file
 * - MATRIX_BOT: sender_localpart from the registration file (default "schildi")
 * - MATRIX_PREFIX: start of the app users' localparts (default "schildi_"), as in its users namespace
 */

const env = (name) => ($os.getenv(name) || "").trim();

/** The settings, or null when the bridge is off. */
function config() {
  const url = env("MATRIX_URL").replace(/\/$/, "");
  const serverName = env("MATRIX_SERVER_NAME");
  const asToken = env("MATRIX_AS_TOKEN");
  const hsToken = env("MATRIX_HS_TOKEN");
  if (!url || !serverName || !asToken || !hsToken) return null;
  return {
    url,
    serverName,
    asToken,
    hsToken,
    bot: `@${env("MATRIX_BOT") || "schildi"}:${serverName}`,
    prefix: env("MATRIX_PREFIX") || "schildi_",
  };
}

/** The Matrix user standing in for an app account. PocketBase IDs are lowercase letters and digits. */
const puppetOf = (cfg, userId) => `@${cfg.prefix}${String(userId).toLowerCase()}:${cfg.serverName}`;

/** Our own users: the bot and every app account. Their events come back to us and are skipped. */
const isOurs = (cfg, sender) => sender === cfg.bot || String(sender).indexOf(`@${cfg.prefix}`) === 0;

const enc = encodeURIComponent;

/**
 * After Synapse couldn't be reached, no more tries for this long. Bridging runs inside the app's
 * request (sending a message), and every try can wait out the timeout, several times per message:
 * without the pause, a Synapse outage would make every chat message hang for many seconds.
 */
const PAUSE_MS = 60 * 1000;
const DOWN_KEY = "matrix:down";

/** One request to Synapse, as `asUser` (default: the bot). Never throws; status 0 = not reachable. */
function call(cfg, method, path, body, asUser) {
  const down = $app.store().get(DOWN_KEY);
  if (down && Date.now() - down < PAUSE_MS) return { status: 0, json: {} };
  const sep = path.indexOf("?") === -1 ? "?" : "&";
  const url = `${cfg.url}${path}${asUser ? `${sep}user_id=${enc(asUser)}` : ""}`;
  try {
    const res = $http.send({
      url,
      method,
      body: body === undefined ? "" : JSON.stringify(body),
      headers: { "content-type": "application/json", authorization: `Bearer ${cfg.asToken}` },
      timeout: 3,
    });
    return { status: res.statusCode, json: res.json || {} };
  } catch (err) {
    console.log(`matrix: not reachable, pausing the bridge for ${PAUSE_MS / 1000} s:`, err);
    $app.store().set(DOWN_KEY, Date.now());
    return { status: 0, json: {} };
  }
}

/**
 * Makes sure the Matrix user for an app account exists, carries the current name and is in the
 * room. Remembered per process, so this costs requests only the first time and after renames.
 */
function ensurePuppet(cfg, userId, name, room) {
  const mxid = puppetOf(cfg, userId);
  const localpart = mxid.slice(1, mxid.indexOf(":"));
  // M_USER_IN_USE (400) just means it exists already
  call(cfg, "POST", "/_matrix/client/v3/register", { type: "m.login.application_service", username: localpart, inhibit_login: true });
  if (name) call(cfg, "PUT", `/_matrix/client/v3/profile/${enc(mxid)}/displayname`, { displayname: name }, mxid);
  // Invite rooms need the bot's invite; public rooms let it join right away
  call(cfg, "POST", `/_matrix/client/v3/rooms/${enc(room)}/invite`, { user_id: mxid });
  const joined = call(cfg, "POST", `/_matrix/client/v3/rooms/${enc(room)}/join`, {}, mxid);
  if (joined.status === 200) $app.store().set(`matrix:${mxid}:${room}`, name || "-");
  else console.log("matrix: could not join", mxid, room, joined.status, JSON.stringify(joined.json));
  return mxid;
}

/**
 * Sends an event into a room as an app account and returns its event ID ("" if it failed).
 * The transaction ID makes retries safe: Synapse sends an event only once per ID.
 */
function sendAs(cfg, userId, name, room, type, txnId, content) {
  const mxid = puppetOf(cfg, userId);
  const known = $app.store().get(`matrix:${mxid}:${room}`);
  if (known === undefined || known === null || (name && known !== name)) ensurePuppet(cfg, userId, name, room);
  const path = `/_matrix/client/v3/rooms/${enc(room)}/send/${enc(type)}/${enc(txnId)}`;
  let res = call(cfg, "PUT", path, content, mxid);
  if (res.status === 403) {
    // Left or was kicked since: join again once
    ensurePuppet(cfg, userId, name, room);
    res = call(cfg, "PUT", path, content, mxid);
  }
  if (res.status !== 200) console.log("matrix: send failed", room, res.status, JSON.stringify(res.json));
  return res.status === 200 ? String(res.json.event_id || "") : "";
}

/** Takes back an event this app account sent (deleted message, removed reaction). */
function redactAs(cfg, userId, room, eventId, txnId) {
  const mxid = puppetOf(cfg, userId);
  const res = call(cfg, "PUT", `/_matrix/client/v3/rooms/${enc(room)}/redact/${enc(eventId)}/${enc(txnId)}`, {}, mxid);
  if (res.status !== 200) console.log("matrix: redact failed", room, res.status, JSON.stringify(res.json));
}

/** Where a Matrix user writes from, by the bridges' usual user ID prefixes. */
function networkOf(sender) {
  const local = String(sender).slice(1).toLowerCase();
  if (local.indexOf("discord_") === 0) return "Discord";
  if (local.indexOf("signal_") === 0) return "Signal";
  if (local.indexOf("telegram_") === 0) return "Telegram";
  if (local.indexOf("whatsapp_") === 0) return "WhatsApp";
  return "Matrix";
}

const clip = (s, n) => (s.length > n ? s.slice(0, n - 1) + "…" : s);

/** "Anna (Discord)": the sender's name in that room, else their profile name, else their user ID. */
function nameOf(cfg, room, sender) {
  let name = "";
  const member = call(cfg, "GET", `/_matrix/client/v3/rooms/${enc(room)}/state/m.room.member/${enc(sender)}`);
  if (member.status === 200) name = String(member.json.displayname || "");
  if (!name) {
    const profile = call(cfg, "GET", `/_matrix/client/v3/profile/${enc(sender)}/displayname`);
    if (profile.status === 200) name = String(profile.json.displayname || "");
  }
  if (!name) name = String(sender).slice(1, String(sender).indexOf(":") > 0 ? String(sender).indexOf(":") : undefined);
  const suffix = ` (${networkOf(sender)})`;
  return clip(name.trim(), 100 - suffix.length) + suffix;
}

/** Plain text of a message event: replies without their quoted fallback, files as a short note. */
function textOf(content) {
  if (!content || typeof content.body !== "string") return "";
  let body = content.body;
  const rel = content["m.relates_to"];
  if (rel && rel["m.in_reply_to"]) {
    // Older clients put "> <@user> quoted text" lines and a blank line before the reply
    const lines = body.split("\n");
    let i = 0;
    while (i < lines.length && lines[i].indexOf(">") === 0) i++;
    if (i > 0 && i < lines.length && lines[i] === "") body = lines.slice(i + 1).join("\n");
  }
  switch (content.msgtype) {
    case "m.text":
    case "m.notice":
      break;
    case "m.emote":
      body = `* ${body}`;
      break;
    case "m.image":
      body = `[Bild] ${body}`;
      break;
    case "m.video":
      body = `[Video] ${body}`;
      break;
    case "m.audio":
      body = `[Audio] ${body}`;
      break;
    case "m.file":
      body = `[Datei] ${body}`;
      break;
    case "m.location":
      body = `[Standort] ${body}`;
      break;
    default:
      return "";
  }
  return clip(body.trim(), 2000);
}

const findOne = (collection, filter, params) => {
  const found = $app.findRecordsByFilter(collection, filter, "", 1, 0, params);
  return found.length > 0 ? found[0] : null;
};

/** The app chat linked to a room; direct and "Vertrauensperson" chats are never bridged. */
function chatForRoom(room) {
  const chat = findOne("chats", "matrixRoom = {:room}", { room: String(room || "") });
  return chat && chat.getString("kind") !== "direct" && chat.getString("kind") !== "trust" ? chat : null;
}

/** The room a chat is linked to, or "" (also for direct chats). */
function roomOf(chat) {
  return chat && chat.getString("kind") !== "direct" && chat.getString("kind") !== "trust" ? chat.getString("matrixRoom") : "";
}

/** Handles one event Synapse sent us. Changes go in with $app.save, so they don't go back out. */
function handleEvent(cfg, ev) {
  if (!ev || typeof ev !== "object") return;
  const sender = String(ev.sender || "");
  const room = String(ev.room_id || "");
  const content = ev.content || {};

  // The bot accepts invites, so an admin only has to invite it to a room to be linked
  if (ev.type === "m.room.member") {
    if (ev.state_key === cfg.bot && content.membership === "invite") {
      call(cfg, "POST", `/_matrix/client/v3/rooms/${enc(room)}/join`, {});
    }
    return;
  }
  if (isOurs(cfg, sender)) return;

  const chat = chatForRoom(room);
  if (!chat) return;
  const eventId = String(ev.event_id || "");

  if (ev.type === "m.room.message") {
    const rel = content["m.relates_to"] || {};
    if (rel.rel_type === "m.replace") {
      // An edit: only the original sender may change a message
      const msg = findOne("messages", "matrixEvent = {:event} && chat = {:chat}", { event: String(rel.event_id || ""), chat: chat.id });
      if (!msg || msg.getString("matrixSender") !== sender) return;
      const text = textOf(content["m.new_content"] || content);
      if (!text) return;
      msg.set("text", text);
      msg.set("edited", new DateTime());
      $app.save(msg);
      return;
    }
    if (!eventId || findOne("messages", "matrixEvent = {:event}", { event: eventId })) return;
    const text = textOf(content);
    if (!text) return;
    const msg = new Record($app.findCollectionByNameOrId("messages"));
    msg.set("chat", chat.id);
    msg.set("text", text);
    msg.set("authorName", nameOf(cfg, room, sender));
    msg.set("authorIsTutor", false);
    msg.set("matrixEvent", eventId);
    msg.set("matrixSender", sender);
    $app.save(msg);
    return;
  }

  if (ev.type === "m.reaction") {
    const rel = content["m.relates_to"] || {};
    const key = String(rel.key || "");
    if (rel.rel_type !== "m.annotation" || !key || !eventId) return;
    if (findOne("reactions", "matrixEvent = {:event}", { event: eventId })) return;
    const msg = findOne("messages", "matrixEvent = {:event} && chat = {:chat}", { event: String(rel.event_id || ""), chat: chat.id });
    if (!msg) return;
    const reaction = new Record($app.findCollectionByNameOrId("reactions"));
    reaction.set("message", msg.id);
    reaction.set("key", clip(key, 64));
    reaction.set("senderName", nameOf(cfg, room, sender));
    reaction.set("matrixEvent", eventId);
    reaction.set("matrixSender", sender);
    $app.save(reaction);
    return;
  }

  if (ev.type === "m.room.redaction") {
    // Only what this sender wrote themselves; moderation on the other side doesn't delete here
    const target = String(ev.redacts || content.redacts || "");
    if (!target) return;
    for (const collection of ["messages", "reactions"]) {
      const record = findOne(collection, "matrixEvent = {:event} && matrixSender = {:sender}", { event: target, sender });
      if (record) $app.delete(record);
    }
  }
}

module.exports = { config, puppetOf, isOurs, sendAs, redactAs, handleEvent, textOf, networkOf, roomOf };
