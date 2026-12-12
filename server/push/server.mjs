// Push container: encrypts Web Push notifications (RFC 8291) and signs them with the VAPID key,
// which PocketBase's JavaScript can't do. Only reachable inside the Docker network.
import * as webpush from 'web-push';

import { createPushServer } from './app.mjs';

const env = (name, fallback) => {
  const value = (process.env[name] ?? fallback ?? '').trim();
  if (!value) {
    console.error(`push: ${name} is not set (see server/.env.example)`);
    process.exit(1);
  }
  return value;
};

// Without keys, push notifications are simply off
if (!process.env.VAPID_PUBLIC_KEY?.trim() || !process.env.VAPID_PRIVATE_KEY?.trim()) {
  console.log('push: no VAPID keys in server/.env, push notifications are off');
  process.exit(0);
}

const publicKey = env('VAPID_PUBLIC_KEY');
const privateKey = env('VAPID_PRIVATE_KEY');
// Push services contact this address if something goes wrong with the notifications
const subject = env('VAPID_SUBJECT');
const secret = env('PUSH_SECRET');
const pocketbase = env('PB_INTERNAL_URL', 'http://pocketbase:8090').replace(/\/$/, '');
const port = Number(process.env.PORT || 8080);

webpush.setVapidDetails(subject, publicKey, privateKey);

const server = createPushServer({
  secret,
  // Kept a day: a phone that is off still gets the message later
  send: (sub, payload) => webpush.sendNotification(sub, payload, { TTL: 86400, urgency: 'high' }),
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
