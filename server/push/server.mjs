// Push container: encrypts Web Push notifications (RFC 8291) and signs them with the VAPID key,
// which PocketBase's JavaScript can't do, and sends Android notifications through Firebase
// Cloud Messaging with the server's own service account. Only reachable inside the Docker network.
import * as webpush from 'web-push';

import { createPushServer } from './app.mjs';
import { createFcmSender, parseServiceAccount } from './fcm.mjs';
import { publicAgent } from './safe-agent.mjs';

const env = (name, fallback) => {
  const value = (process.env[name] ?? fallback ?? '').trim();
  if (!value) {
    console.error(`push: ${name} is not set (see server/.env.example)`);
    process.exit(1);
  }
  return value;
};

const web = !!(process.env.VAPID_PUBLIC_KEY?.trim() && process.env.VAPID_PRIVATE_KEY?.trim());
let account;
try {
  account = parseServiceAccount(process.env.FCM_SERVICE_ACCOUNT);
} catch (err) {
  console.error(`push: ${err.message} (see server/README.md)`);
  process.exit(1);
}

// Without keys only UnifiedPush works (it needs none); browsers and Firebase stay off
if (!web && !account) {
  console.log('push: no VAPID keys and no FCM_SERVICE_ACCOUNT in server/.env, only UnifiedPush is on');
}

const secret = env('PUSH_SECRET');
const pocketbase = env('PB_INTERNAL_URL', 'http://pocketbase:8090').replace(/\/$/, '');
const port = Number(process.env.PORT || 8080);

if (web) {
  // Push services contact this address if something goes wrong with the notifications
  webpush.setVapidDetails(env('VAPID_SUBJECT'), env('VAPID_PUBLIC_KEY'), env('VAPID_PRIVATE_KEY'));
}
console.log(
  `push: web ${web ? 'on' : 'off'}, android ${account ? `on (Firebase project ${account.projectId})` : 'off'}, unifiedpush on`,
);
const upAgent = publicAgent();

const server = createPushServer({
  secret,
  // Kept a day: a phone that is off still gets the message later
  send: web ? (sub, payload) => webpush.sendNotification(sub, payload, { TTL: 86400, urgency: 'high' }) : undefined,
  sendFcm: account ? createFcmSender(account) : undefined,
  // Only public addresses, 10 s at most; signed with the VAPID key when there is one
  sendUnifiedPush: (sub, payload) =>
    webpush.sendNotification(sub, payload, { TTL: 86400, urgency: 'high', agent: upAgent, timeout: 10000 }),
  onExpired: async (endpoints) => {
    const res = await fetch(`${pocketbase}/api/schildi/push/expired`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${secret}` },
      body: JSON.stringify({ endpoints }),
    });
    if (!res.ok) throw new Error(`PocketBase answered ${res.status}`);
  },
});

server.listen(port, () => console.log(`push: listening on ${port}`));
for (const signal of ['SIGTERM', 'SIGINT']) process.on(signal, () => server.close(() => process.exit(0)));
