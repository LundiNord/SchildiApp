// Tests of the push container: node --test test.mjs (CI job "server")
import assert from 'node:assert/strict';
import { createECDH, randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { describe, it } from 'node:test';

import ece from 'http_ece';
import * as webpush from 'web-push';

import { createPushServer, isPushEndpoint } from './app.mjs';

const SECRET = 'test-secret';

async function start(options = {}) {
  const sent = [];
  const expired = [];
  const server = createPushServer({
    secret: SECRET,
    send: options.send ?? (async (sub, payload) => sent.push({ sub, payload: JSON.parse(payload) })),
    onExpired: async (endpoints) => expired.push(...endpoints),
    log: () => {},
  });
  server.listen(0);
  await once(server, 'listening');
  const url = `http://127.0.0.1:${server.address().port}`;
  const post = (body, secret = SECRET) =>
    fetch(`${url}/send`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${secret}` },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    });
  return { server, url, post, sent, expired };
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 50));
const note = (endpoint, payload = { title: 'Infos', body: 'Hallo' }) => ({ endpoint, keys: { p256dh: 'x', auth: 'y' }, payload });

describe('push endpoints', () => {
  it('accepts only the push services of the browsers', () => {
    assert.ok(isPushEndpoint('https://fcm.googleapis.com/fcm/send/abc'));
    assert.ok(isPushEndpoint('https://updates.push.services.mozilla.com/wpush/v2/abc'));
    assert.ok(isPushEndpoint('https://web.push.apple.com/QH4'));
    assert.ok(isPushEndpoint('https://wns2-par02p.notify.windows.com/w/?token=1'));
    assert.ok(!isPushEndpoint('http://fcm.googleapis.com/fcm/send/abc'), 'no plain http');
    assert.ok(!isPushEndpoint('https://fcm.googleapis.com.evil.example/x'));
    assert.ok(!isPushEndpoint('https://evilpush.apple.com.example/x'));
    assert.ok(!isPushEndpoint('https://fcm.googleapis.com:8443/x'), 'no other ports');
    assert.ok(!isPushEndpoint('https://127.0.0.1/x'));
    assert.ok(!isPushEndpoint('https://pocketbase:8090/api'));
    assert.ok(!isPushEndpoint('not a url'));
  });
});

describe('push server', () => {
  it('refuses requests without the shared secret', async () => {
    const { server, post } = await start();
    assert.equal((await post({ notifications: [] }, 'wrong')).status, 403);
    server.close();
  });

  it('delivers valid notifications in the background and skips other addresses', async () => {
    const { server, post, sent } = await start();
    const res = await post({ notifications: [note('https://fcm.googleapis.com/fcm/send/a'), note('http://10.0.0.1/steal')] });
    assert.equal(res.status, 202);
    assert.deepEqual(await res.json(), { accepted: 1, rejected: 1 });
    await settle();
    assert.equal(sent.length, 1);
    assert.equal(sent[0].sub.endpoint, 'https://fcm.googleapis.com/fcm/send/a');
    assert.deepEqual(sent[0].payload, { title: 'Infos', body: 'Hallo' });
    server.close();
  });

  it('reports subscriptions the push service dropped', async () => {
    const send = async (sub) => {
      if (sub.endpoint.endsWith('gone')) throw new webpush.WebPushError('gone', 410, {}, '', sub.endpoint);
      if (sub.endpoint.endsWith('down')) throw new webpush.WebPushError('down', 503, {}, '', sub.endpoint);
    };
    const { server, post, expired } = await start({ send });
    await post({
      notifications: [
        note('https://fcm.googleapis.com/fcm/send/gone'),
        note('https://fcm.googleapis.com/fcm/send/down'),
        note('https://fcm.googleapis.com/fcm/send/fine'),
      ],
    });
    await settle();
    // A service that is down for a moment doesn't cost anyone their subscription
    assert.deepEqual(expired, ['https://fcm.googleapis.com/fcm/send/gone']);
    server.close();
  });

  it('answers bad requests with 400', async () => {
    const { server, post } = await start();
    assert.equal((await post('{nope')).status, 400);
    assert.equal((await post({})).status, 400);
    server.close();
  });
});

describe('encryption', () => {
  it('produces a message only the subscribed browser can read (RFC 8291)', () => {
    // What a browser creates when subscribing
    const browser = createECDH('prime256v1');
    browser.generateKeys();
    const authSecret = randomBytes(16);
    const sub = {
      endpoint: 'https://fcm.googleapis.com/fcm/send/test',
      keys: { p256dh: browser.getPublicKey('base64url'), auth: authSecret.toString('base64url') },
    };
    const vapid = webpush.generateVAPIDKeys();
    const payload = JSON.stringify({ title: 'Gruppe A', body: 'Alex: Hallo' });
    const request = webpush.generateRequestDetails(sub, payload, {
      vapidDetails: { subject: 'mailto:test@example.org', publicKey: vapid.publicKey, privateKey: vapid.privateKey },
      TTL: 60,
    });

    assert.equal(request.endpoint, sub.endpoint);
    assert.match(request.headers.Authorization, /^vapid t=.+, k=/);
    const plain = ece.decrypt(request.body, { version: 'aes128gcm', privateKey: browser, authSecret: authSecret.toString('base64url') });
    assert.equal(plain.toString('utf8'), payload);
  });
});
