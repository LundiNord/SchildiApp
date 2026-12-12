// Firebase Cloud Messaging (HTTP v1 API) for the native Android app, without Google's SDKs:
// the service account signs a token request (RS256 JWT), Google answers with an access token
// for an hour, and each notification is one POST to messages:send.
import { createSign } from 'node:crypto';

const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const SCOPE = 'https://www.googleapis.com/auth/firebase.messaging';

/**
 * Reads the service account from FCM_SERVICE_ACCOUNT: its JSON, or the JSON as base64
 * (one line, easier in .env). Returns null when it is empty.
 */
export function parseServiceAccount(value) {
  const raw = String(value ?? '').trim();
  if (!raw) return null;
  const text = raw.startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8');
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error('FCM_SERVICE_ACCOUNT is neither JSON nor base64 JSON');
  }
  for (const key of ['project_id', 'client_email', 'private_key']) {
    if (typeof json[key] !== 'string' || !json[key]) throw new Error(`FCM_SERVICE_ACCOUNT has no ${key}`);
  }
  return { projectId: json.project_id, clientEmail: json.client_email, privateKey: json.private_key };
}

const b64url = (data) => Buffer.from(data).toString('base64url');

/** The signed request for an access token (RFC 7523) */
export function signedAssertion({ clientEmail, privateKey }, now = Date.now()) {
  const iat = Math.floor(now / 1000);
  const header = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claims = b64url(JSON.stringify({ iss: clientEmail, scope: SCOPE, aud: TOKEN_URL, iat, exp: iat + 3600 }));
  const signature = createSign('RSA-SHA256').update(`${header}.${claims}`).sign(privateKey, 'base64url');
  return `${header}.${claims}.${signature}`;
}

/** What the Android app gets: Expo's notification service reads title, message, body (JSON) and tag. */
export function fcmMessage(token, payload) {
  const tag = String(payload.tag ?? '');
  return {
    message: {
      token,
      data: {
        title: String(payload.title ?? ''),
        message: String(payload.body ?? ''),
        // Handed to the app when the notification is tapped
        body: JSON.stringify({ path: String(payload.path ?? '') }),
        // Same tag: a new message of a chat replaces its older notification
        ...(tag ? { tag } : {}),
        channelId: 'chat',
      },
      // Kept a day: a phone that is off still gets the message later
      android: { priority: 'HIGH', ttl: '86400s', ...(tag ? { collapse_key: tag } : {}) },
    },
  };
}

/** Error codes that mean the app was uninstalled or the token belongs to another Firebase project */
const GONE = new Set(['UNREGISTERED', 'SENDER_ID_MISMATCH']);

/**
 * send(token, payload) for the push container. Errors carry statusCode 410 when the token is gone,
 * so the subscription gets removed like an expired browser one.
 *
 * @param {{ projectId: string, clientEmail: string, privateKey: string }} account
 * @param {{ fetch?: typeof fetch, now?: () => number }} [options]
 */
export function createFcmSender(account, { fetch: doFetch = fetch, now = Date.now } = {}) {
  let cached = { token: '', until: 0 };
  let pending = null;

  async function accessToken() {
    if (cached.token && now() < cached.until) return cached.token;
    pending ??= (async () => {
      const res = await doFetch(TOKEN_URL, {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
          assertion: signedAssertion(account, now()),
        }).toString(),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok || typeof body.access_token !== 'string') {
        throw new Error(`Google refused the service account (${res.status} ${body.error ?? ''})`.trim());
      }
      // A minute early, so a token never runs out on the way
      cached = { token: body.access_token, until: now() + (Number(body.expires_in) || 3600) * 1000 - 60_000 };
      return cached.token;
    })().finally(() => {
      pending = null;
    });
    return pending;
  }

  const url = `https://fcm.googleapis.com/v1/projects/${encodeURIComponent(account.projectId)}/messages:send`;

  return async function send(token, payload) {
    const res = await doFetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${await accessToken()}` },
      body: JSON.stringify(fcmMessage(token, payload)),
    });
    if (res.ok) return;
    const body = await res.json().catch(() => ({}));
    const codes = (body.error?.details ?? []).map((d) => d?.errorCode).filter(Boolean);
    if (res.status === 401) cached = { token: '', until: 0 };
    const err = new Error(`FCM answered ${res.status} ${codes.join(',')}`.trim());
    err.statusCode = res.status === 404 || codes.some((c) => GONE.has(c)) ? 410 : res.status;
    throw err;
  };
}
