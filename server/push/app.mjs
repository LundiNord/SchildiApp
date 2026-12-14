// The push container's HTTP part, kept apart from server.mjs so tests can run it with a fake sender.
import { createServer } from 'node:http';

/** Same list as pb_hooks/push_lib.js: only the browsers' push services get requests. */
const PUSH_HOSTS = [
  /^fcm\.googleapis\.com$/,
  /^updates\.push\.services\.mozilla\.com$/,
  /^([a-z0-9-]+\.)*push\.apple\.com$/,
  /^([a-z0-9-]+\.)*notify\.windows\.com$/,
];

/** Native Android app: "fcm:" and the device's Firebase token (same rule as push_lib.js) */
const FCM_TOKEN = /^fcm:[A-Za-z0-9_:-]{20,900}$/;

export const isFcmEndpoint = (endpoint) => FCM_TOKEN.test(String(endpoint ?? ''));

/**
 * Native Android app with UnifiedPush: "up:" and the distributor's https address (same rule as
 * push_lib.js). Any host: send must refuse internal addresses (safe-agent.mjs).
 */
export function unifiedPushUrl(endpoint) {
  const s = String(endpoint ?? '');
  if (!s.startsWith('up:') || s.length > 1000) return null;
  try {
    const url = new URL(s.slice(3));
    if (url.protocol !== 'https:' || url.username || url.password) return null;
    const host = url.hostname.toLowerCase();
    if (host.startsWith('[') || /^[0-9.]+$/.test(host) || !host.includes('.')) return null;
    if (/(^|\.)(localhost|local|internal|lan|home\.arpa)$/.test(host)) return null;
    return url.href;
  } catch {
    return null;
  }
}

export function isPushEndpoint(endpoint) {
  try {
    const url = new URL(String(endpoint));
    return url.protocol === 'https:' && !url.port && PUSH_HOSTS.some((re) => re.test(url.hostname.toLowerCase()));
  } catch {
    return false;
  }
}

const MAX_BODY = 5 * 1024 * 1024;
const MAX_NOTIFICATIONS = 5000;
/** How many deliveries run at once */
const PARALLEL = 20;

const hasKeys = (n) => typeof n.keys?.p256dh === 'string' && typeof n.keys?.auth === 'string';

function validNotification(n, { send, sendFcm, sendUnifiedPush }) {
  if (!n || typeof n !== 'object' || !n.payload || typeof n.payload !== 'object') return false;
  if (isFcmEndpoint(n.endpoint)) return !!sendFcm;
  if (unifiedPushUrl(n.endpoint)) return !!sendUnifiedPush && hasKeys(n);
  return !!send && isPushEndpoint(n.endpoint) && hasKeys(n);
}

/**
 * POST /send (Authorization: Bearer <secret>) with { notifications: [{ endpoint, keys, payload }] }.
 * Answers 202 at once and delivers in the background, so a chat message never waits for push.
 * Browser endpoints go to send (Web Push), "fcm:<token>" ones to sendFcm (Android app with
 * Google Play), "up:<https address>" ones to sendUnifiedPush (Web Push to the distributor of an
 * Android phone without Google); without the matching sender, those notifications are rejected. Subscriptions the push service says are
 * gone (404/410) are passed to onExpired.
 *
 * @param {{ secret: string, send?: (sub: object, payload: string) => Promise<unknown>, sendFcm?: (token: string, payload: object) => Promise<unknown>, sendUnifiedPush?: (sub: object, payload: string) => Promise<unknown>, onExpired: (endpoints: string[]) => Promise<void>, log?: (...a: unknown[]) => void }} options
 */
export function createPushServer({ secret, send, sendFcm, sendUnifiedPush, onExpired, log = console.log }) {
  if (!secret) throw new Error('PUSH_SECRET is not set');

  async function deliver(notifications) {
    const expired = [];
    let failed = 0;
    for (let i = 0; i < notifications.length; i += PARALLEL) {
      await Promise.all(
        notifications.slice(i, i + PARALLEL).map(async (n) => {
          try {
            const upUrl = unifiedPushUrl(n.endpoint);
            if (isFcmEndpoint(n.endpoint)) await sendFcm(n.endpoint.slice(4), n.payload);
            else if (upUrl) await sendUnifiedPush({ endpoint: upUrl, keys: n.keys }, JSON.stringify(n.payload));
            else await send({ endpoint: n.endpoint, keys: n.keys }, JSON.stringify(n.payload));
          } catch (err) {
            if (err?.statusCode === 404 || err?.statusCode === 410) expired.push(n.endpoint);
            else failed++;
          }
        }),
      );
    }
    if (failed) log(`push: ${failed} of ${notifications.length} not delivered`);
    if (expired.length) {
      try {
        await onExpired(expired);
      } catch (err) {
        log('push: could not report expired subscriptions:', err?.message ?? err);
      }
    }
  }

  return createServer((req, res) => {
    const reply = (status, body = {}) => {
      res.writeHead(status, { 'content-type': 'application/json' });
      res.end(JSON.stringify(body));
    };
    if (req.method === 'GET' && req.url === '/health') return reply(200, { ok: true });
    if (req.method !== 'POST' || req.url !== '/send') return reply(404, { error: 'not found' });
    if (req.headers.authorization !== `Bearer ${secret}`) return reply(403, { error: 'forbidden' });

    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY) {
        reply(413, { error: 'too large' });
        req.destroy();
      } else chunks.push(chunk);
    });
    req.on('end', () => {
      if (res.writableEnded) return;
      let body;
      try {
        body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      } catch {
        return reply(400, { error: 'invalid JSON' });
      }
      const list = Array.isArray(body?.notifications) ? body.notifications : null;
      if (!list || list.length > MAX_NOTIFICATIONS) return reply(400, { error: 'notifications missing or too many' });
      const senders = { send, sendFcm, sendUnifiedPush };
      const valid = list.filter((n) => validNotification(n, senders));
      reply(202, { accepted: valid.length, rejected: list.length - valid.length });
      deliver(valid).catch((err) => log('push: delivery failed:', err?.message ?? err));
    });
  });
}
