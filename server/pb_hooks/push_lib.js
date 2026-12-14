/// <reference path="../pb_data/types.d.ts" />

/**
 * Helpers for pb_hooks/push.pb.js (loaded with require() inside handlers).
 * Web Push needs elliptic-curve encryption that PocketBase's JavaScript can't do, so the
 * separate push container (server/push) encrypts and delivers; this file decides who gets what.
 */

/**
 * Push services of the browsers. Subscriptions must point to one of them, so the push
 * container never sends requests to other addresses someone typed in.
 */
const PUSH_HOSTS = [
  /^fcm\.googleapis\.com$/, // Chrome, Edge (Chromium), Android browsers
  /^updates\.push\.services\.mozilla\.com$/, // Firefox
  /^([a-z0-9-]+\.)*push\.apple\.com$/, // Safari, iOS home screen apps
  /^([a-z0-9-]+\.)*notify\.windows\.com$/, // older Edge
];

/**
 * Native Android app: the endpoint is "fcm:" and the device's Firebase token. The push container
 * sends those through the FCM HTTP v1 API with the server's own Firebase service account.
 */
const FCM_TOKEN = /^fcm:[A-Za-z0-9_:-]{20,900}$/;

function isFcmEndpoint(endpoint) {
  return FCM_TOKEN.test(String(endpoint || ""));
}

/**
 * Native Android app with UnifiedPush (phones without Google Play): "up:" and the https address
 * the person's distributor app (e.g. ntfy) handed out. That can be any server, so this only
 * refuses what is obviously internal; the push container checks the resolved IP address before
 * every request (server/push/safe-agent.mjs).
 */
const UP_ENDPOINT = /^up:https:\/\/([^/?#@\s]+)(\/[^\s]*)?$/;

function isUnifiedPushEndpoint(endpoint) {
  const s = String(endpoint || "");
  const m = UP_ENDPOINT.exec(s);
  if (!m || s.length > 1000) return false;
  const host = m[1].replace(/:\d{1,5}$/, "").toLowerCase();
  // Names only (no IP addresses), with a dot, and not a local-only name
  if (host.startsWith("[") || /^[0-9.]+$/.test(host) || !host.includes(".")) return false;
  if (/(^|\.)(localhost|local|internal|lan|home\.arpa)$/.test(host)) return false;
  return /^[a-z0-9.-]+$/.test(host);
}

function isPushEndpoint(endpoint) {
  if (isFcmEndpoint(endpoint) || isUnifiedPushEndpoint(endpoint)) return true;
  const m = /^https:\/\/([^/:?#]+)(\/|$)/.exec(String(endpoint || ""));
  return !!m && PUSH_HOSTS.some((re) => re.test(m[1].toLowerCase()));
}

const TEXTS = {
  de: { group: "Gruppe", infos: "Infos", alle: "Alle" },
  en: { group: "Group", infos: "Infos", alle: "Alle" },
};

const shorten = (s, n) => (s.length > n ? s.slice(0, n - 1) + "…" : s);

/** Title and text of the notification for one chat message, in the subscription's language. */
function notificationFor(chat, message, lang) {
  const t = TEXTS[lang] || TEXTS.de;
  const kind = chat.getString("kind");
  const author = message.getString("authorName") || "?";
  const text = shorten(message.getString("text"), 180);
  let title;
  if (kind === "direct") title = author;
  else if (kind === "broadcast") title = chat.getString("name") || t.infos;
  else if (kind === "open") title = chat.getString("name") || t.alle;
  else title = chat.getString("name") || t.group;
  return {
    title,
    body: kind === "direct" ? text : `${author}: ${text}`,
    // Opened relative to the web app's address by the service worker
    path: `/chat/${chat.id}`,
    // One notification per chat: a new message replaces the older one
    tag: `chat-${chat.id}`,
  };
}

/** Subscriptions that should hear about a new message: everyone in the chat except its author. */
function recipientsFor(chat, authorId) {
  const kind = chat.getString("kind");
  const find = (filter, params) => $app.findRecordsByFilter("push_subscriptions", filter, "", 0, 0, params);
  if (kind === "broadcast") return find("user != {:author}", { author: authorId });
  if (kind === "open") return find("user != {:author} && alle = true", { author: authorId });
  const out = [];
  const members = chat.get("members") || [];
  for (let i = 0; i < members.length; i++) {
    const id = String(members[i]);
    if (id === authorId) continue;
    for (const sub of find("user = {:user}", { user: id })) out.push(sub);
  }
  return out;
}

/** Hands the notifications to the push container. Never throws: a message must not fail because of push. */
function send(notifications) {
  const url = ($os.getenv("PUSH_URL") || "").replace(/\/$/, "");
  const secret = $os.getenv("PUSH_SECRET") || "";
  if (!url || !secret || notifications.length === 0) return;
  try {
    const res = $http.send({
      url: `${url}/send`,
      method: "POST",
      body: JSON.stringify({ notifications }),
      headers: { "content-type": "application/json", authorization: `Bearer ${secret}` },
      timeout: 5,
    });
    if (res.statusCode >= 300) console.log("push: container answered", res.statusCode);
  } catch (err) {
    console.log("push: container not reachable:", err);
  }
}

module.exports = { isPushEndpoint, isFcmEndpoint, isUnifiedPushEndpoint, notificationFor, recipientsFor, send };
