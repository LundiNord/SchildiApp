// Tests of the push container: node --test test.mjs (CI job "server")
import assert from 'node:assert/strict';
import { createECDH, createVerify, generateKeyPairSync, randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { describe, it } from 'node:test';

import ece from 'http_ece';
import * as webpush from 'web-push';

import { createPushServer, isPushEndpoint, unifiedPushUrl } from './app.mjs';
import { createFcmSender, fcmMessage, parseServiceAccount } from './fcm.mjs';
import { isPublicAddress, publicAgent, publicLookup } from './safe-agent.mjs';

const SECRET = 'test-secret';

async function start(options = {}) {
  const sent = [];
  const expired = [];
  const server = createPushServer({
    secret: SECRET,
    send: options.send ?? (async (sub, payload) => sent.push({ sub, payload: JSON.parse(payload) })),
    sendFcm: 'sendFcm' in options ? options.sendFcm : async (token, payload) => sent.push({ token, payload }),
    sendUnifiedPush:
      'sendUnifiedPush' in options
        ? options.sendUnifiedPush
        : async (sub, payload) => sent.push({ up: sub, payload: JSON.parse(payload) }),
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

describe('push server limits', () => {
  it('answers health checks and nothing else', async () => {
    const { server, url } = await start();
    assert.deepEqual(await (await fetch(`${url}/health`)).json(), { ok: true });
    assert.equal((await fetch(`${url}/send`)).status, 404, 'GET /send');
    assert.equal((await fetch(`${url}/other`, { method: 'POST' })).status, 404);
    server.close();
  });

  it('refuses huge bodies and too many notifications at once', async () => {
    const { server, post, sent } = await start();
    const big = await post({ notifications: [note('https://fcm.googleapis.com/fcm/send/a', { body: 'x'.repeat(6 * 1024 * 1024) })] }).catch(
      (err) => ({ status: err.cause?.code ?? 'reset' }),
    );
    assert.ok(big.status === 413 || big.status === 'reset' || big.status === 'ECONNRESET' || big.status === 'EPIPE', `got ${big.status}`);
    const many = Array.from({ length: 5001 }, (_, i) => note(`https://fcm.googleapis.com/fcm/send/${i}`));
    assert.equal((await post({ notifications: many })).status, 400);
    await settle();
    assert.equal(sent.length, 0);
    server.close();
  });

  it('rejects notifications without keys or payload', async () => {
    const { server, post } = await start();
    const res = await post({
      notifications: [
        { endpoint: 'https://fcm.googleapis.com/fcm/send/a', payload: { title: 'x' } },
        { endpoint: 'https://fcm.googleapis.com/fcm/send/b', keys: { p256dh: 'x', auth: 'y' } },
        { endpoint: 'https://fcm.googleapis.com/fcm/send/c', keys: { p256dh: 1, auth: 'y' }, payload: {} },
        null,
        'text',
        note('https://fcm.googleapis.com/fcm/send/ok'),
      ],
    });
    assert.deepEqual(await res.json(), { accepted: 1, rejected: 5 });
    server.close();
  });

  it('with Android only, rejects browser notifications', async () => {
    const sent = [];
    const server = createPushServer({
      secret: SECRET,
      sendFcm: async (token) => sent.push(token),
      onExpired: async () => {},
      log: () => {},
    });
    server.listen(0);
    await once(server, 'listening');
    const res = await fetch(`http://127.0.0.1:${server.address().port}/send`, {
      method: 'POST',
      headers: { authorization: `Bearer ${SECRET}` },
      body: JSON.stringify({ notifications: [note('https://fcm.googleapis.com/fcm/send/a'), { endpoint: 'fcm:' + 'a'.repeat(30), payload: {} }] }),
    });
    assert.deepEqual(await res.json(), { accepted: 1, rejected: 1 });
    await settle();
    assert.deepEqual(sent, ['a'.repeat(30)]);
    server.close();
  });

  it('keeps delivering when one fails, and survives PocketBase being down', async () => {
    const logs = [];
    const delivered = [];
    const server = createPushServer({
      secret: SECRET,
      send: async (sub) => {
        if (sub.endpoint.endsWith('/3')) throw new Error('timeout');
        if (sub.endpoint.endsWith('/4')) throw Object.assign(new Error('gone'), { statusCode: 404 });
        delivered.push(sub.endpoint);
      },
      onExpired: async () => {
        throw new Error('PocketBase answered 502');
      },
      log: (...a) => logs.push(a.join(' ')),
    });
    server.listen(0);
    await once(server, 'listening');
    // More than one batch of parallel deliveries
    const list = Array.from({ length: 45 }, (_, i) => note(`https://fcm.googleapis.com/fcm/send/${i}`));
    const res = await fetch(`http://127.0.0.1:${server.address().port}/send`, {
      method: 'POST',
      headers: { authorization: `Bearer ${SECRET}` },
      body: JSON.stringify({ notifications: list }),
    });
    assert.equal(res.status, 202);
    await settle();
    assert.equal(delivered.length, 43);
    assert.ok(logs.some((l) => l.includes('1 of 45 not delivered')), logs.join('\n'));
    assert.ok(logs.some((l) => l.includes('could not report expired') && l.includes('502')), logs.join('\n'));
    server.close();
  });

  it('needs a secret to start', () => {
    assert.throws(() => createPushServer({ secret: '', onExpired: async () => {} }), /PUSH_SECRET/);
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

const FCM_TOKEN = 'fcm:' + 'dTk3_abc-XYZ:APA91b'.padEnd(150, 'x');

describe('android (FCM)', () => {
  it('routes fcm: endpoints to the FCM sender, without browser keys', async () => {
    const { server, post, sent } = await start();
    const res = await post({
      notifications: [
        { endpoint: FCM_TOKEN, payload: { title: 'Infos', body: 'Hallo' } },
        note('https://fcm.googleapis.com/fcm/send/abc'),
        { endpoint: 'fcm:short', payload: { title: 'x' } },
      ],
    });
    assert.deepEqual(await res.json(), { accepted: 2, rejected: 1 });
    await settle();
    assert.deepEqual(sent.find((s) => s.token)?.token, FCM_TOKEN.slice(4));
    assert.ok(sent.find((s) => s.sub)?.sub.endpoint.startsWith('https://'));
    server.close();
  });

  it('rejects fcm: endpoints when Android is not set up', async () => {
    const { server, post } = await start({ sendFcm: undefined });
    const res = await post({ notifications: [{ endpoint: FCM_TOKEN, payload: { title: 'x' } }] });
    assert.deepEqual(await res.json(), { accepted: 0, rejected: 1 });
    server.close();
  });

  it('reports uninstalled apps as expired', async () => {
    const { server, post, expired } = await start({
      sendFcm: async () => {
        throw Object.assign(new Error('gone'), { statusCode: 410 });
      },
    });
    await post({ notifications: [{ endpoint: FCM_TOKEN, payload: { title: 'x' } }] });
    await settle();
    assert.deepEqual(expired, [FCM_TOKEN]);
    server.close();
  });

  it('builds the data message the Expo app shows', () => {
    const m = fcmMessage('tok', { title: 'Gruppe A', body: 'Alex: Hallo', path: '/chat/abc', tag: 'chat-abc' });
    assert.deepEqual(m, {
      message: {
        token: 'tok',
        data: {
          title: 'Gruppe A',
          message: 'Alex: Hallo',
          body: '{"path":"/chat/abc"}',
          tag: 'chat-abc',
          channelId: 'chat',
        },
        android: { priority: 'HIGH', ttl: '86400s', collapse_key: 'chat-abc' },
      },
    });
  });

  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const json = {
    type: 'service_account',
    project_id: 'schildi-test',
    client_email: 'push@schildi-test.iam.gserviceaccount.com',
    private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }),
  };

  it('reads the service account as JSON or base64', () => {
    assert.equal(parseServiceAccount(''), null);
    assert.equal(parseServiceAccount(JSON.stringify(json)).projectId, 'schildi-test');
    assert.equal(parseServiceAccount(Buffer.from(JSON.stringify(json)).toString('base64')).clientEmail, json.client_email);
    assert.throws(() => parseServiceAccount('{"project_id":"x"}'), /client_email/);
    assert.throws(() => parseServiceAccount('nonsense'), /JSON/);
  });

  it('signs in with the service account, reuses the token and maps errors', async () => {
    const calls = [];
    let answer = { status: 200, body: {} };
    const fakeFetch = async (url, init) => {
      calls.push({ url, init });
      if (url === 'https://oauth2.googleapis.com/token') {
        return new Response(JSON.stringify({ access_token: 'ya29.test', expires_in: 3600 }), { status: 200 });
      }
      return new Response(JSON.stringify(answer.body), { status: answer.status });
    };
    const send = createFcmSender(parseServiceAccount(JSON.stringify(json)), { fetch: fakeFetch });
    await send('tok1', { title: 'a', body: 'b', path: '/chat/x', tag: 'chat-x' });
    await send('tok2', { title: 'a', body: 'b' });

    const tokenCalls = calls.filter((c) => c.url.includes('oauth2'));
    assert.equal(tokenCalls.length, 1, 'access token is cached');
    const assertion = new URLSearchParams(tokenCalls[0].init.body).get('assertion');
    const [h, c, sig] = assertion.split('.');
    assert.ok(createVerify('RSA-SHA256').update(`${h}.${c}`).verify(publicKey, sig, 'base64url'), 'JWT signature');
    const claims = JSON.parse(Buffer.from(c, 'base64url').toString());
    assert.equal(claims.iss, json.client_email);
    assert.equal(claims.scope, 'https://www.googleapis.com/auth/firebase.messaging');

    const sendCall = calls.find((x) => x.url.includes('messages:send'));
    assert.equal(sendCall.url, 'https://fcm.googleapis.com/v1/projects/schildi-test/messages:send');
    assert.equal(sendCall.init.headers.authorization, 'Bearer ya29.test');
    assert.equal(JSON.parse(sendCall.init.body).message.token, 'tok1');

    answer = { status: 404, body: { error: { details: [{ errorCode: 'UNREGISTERED' }] } } };
    await assert.rejects(send('tok3', { title: 'a' }), (err) => err.statusCode === 410);
    answer = { status: 403, body: { error: { details: [{ errorCode: 'SENDER_ID_MISMATCH' }] } } };
    await assert.rejects(send('tok3', { title: 'a' }), (err) => err.statusCode === 410);
    answer = { status: 503, body: { error: { details: [{ errorCode: 'UNAVAILABLE' }] } } };
    await assert.rejects(send('tok3', { title: 'a' }), (err) => err.statusCode === 503);
  });
});

describe('android (UnifiedPush)', () => {
  it('accepts up: endpoints on public https names only', () => {
    assert.equal(unifiedPushUrl('up:https://ntfy.sh/upAbC123?up=1'), 'https://ntfy.sh/upAbC123?up=1');
    assert.equal(unifiedPushUrl('up:https://push.example.org:8443/x'), 'https://push.example.org:8443/x');
    assert.equal(unifiedPushUrl('https://ntfy.sh/upAbC123'), null, 'needs the prefix');
    assert.equal(unifiedPushUrl('up:http://ntfy.sh/x'), null, 'no plain http');
    assert.equal(unifiedPushUrl('up:https://127.0.0.1/x'), null, 'no IP addresses');
    assert.equal(unifiedPushUrl('up:https://[::1]/x'), null);
    assert.equal(unifiedPushUrl('up:https://pocketbase:8090/api'), null, 'no names without a dot');
    assert.equal(unifiedPushUrl('up:https://foo.localhost/x'), null);
    assert.equal(unifiedPushUrl('up:https://nas.local/x'), null);
    assert.equal(unifiedPushUrl('up:https://user:pw@ntfy.sh/x'), null, 'no credentials');
    assert.equal(unifiedPushUrl('up:https://ntfy.sh/' + 'a'.repeat(1000)), null, 'not too long');
    assert.ok(!isPushEndpoint('up:https://ntfy.sh/x'), 'not a browser endpoint');
  });

  it('routes up: endpoints to the UnifiedPush sender with their keys', async () => {
    const { server, post, sent } = await start();
    const res = await post({
      notifications: [note('up:https://ntfy.sh/upAbC'), { endpoint: 'up:https://ntfy.sh/nokeys', payload: { title: 'x' } }, note('up:https://10.0.0.1/x')],
    });
    assert.deepEqual(await res.json(), { accepted: 1, rejected: 2 });
    await settle();
    assert.deepEqual(sent, [{ up: { endpoint: 'https://ntfy.sh/upAbC', keys: { p256dh: 'x', auth: 'y' } }, payload: { title: 'Infos', body: 'Hallo' } }]);
    server.close();
  });

  it('rejects up: endpoints without a UnifiedPush sender, and reports dropped ones', async () => {
    const off = await start({ sendUnifiedPush: undefined });
    assert.deepEqual(await (await off.post({ notifications: [note('up:https://ntfy.sh/a')] })).json(), { accepted: 0, rejected: 1 });
    off.server.close();
    const sendUnifiedPush = async (sub) => {
      throw new webpush.WebPushError('gone', 404, {}, '', sub.endpoint);
    };
    const { server, post, expired } = await start({ sendUnifiedPush });
    await post({ notifications: [note('up:https://ntfy.sh/gone')] });
    await settle();
    assert.deepEqual(expired, ['up:https://ntfy.sh/gone']);
    server.close();
  });

  it('tells public from internal addresses', () => {
    for (const ip of ['1.1.1.1', '217.154.183.78', '2a01:4f8::1', '2001:ba0:2b2:d500::1', '::ffff:8.8.8.8']) {
      assert.ok(isPublicAddress(ip), ip);
    }
    for (const ip of ['127.0.0.1', '10.1.2.3', '172.18.0.2', '192.168.178.1', '169.254.169.254', '100.64.0.1', '0.0.0.0', '224.0.0.1', '::1', '::', 'fd00::1', 'fe80::1', '::ffff:127.0.0.1', '64:ff9b::a00:1', 'not-an-ip']) {
      assert.ok(!isPublicAddress(ip), ip);
    }
  });

  it('refuses to connect to names that resolve to internal addresses', async () => {
    const err = await new Promise((resolve) => publicLookup('localhost', {}, (e) => resolve(e)));
    assert.equal(err?.code, 'ENOTPUBLIC');
    // Through web-push and the agent, as the push container sends
    const keys = createECDH('prime256v1');
    keys.generateKeys();
    const sub = { endpoint: 'https://localhost:9/x', keys: { p256dh: keys.getPublicKey('base64url'), auth: randomBytes(16).toString('base64url') } };
    await assert.rejects(webpush.sendNotification(sub, '{}', { agent: publicAgent(), timeout: 2000, vapidDetails: null }), (e) => e.code === 'ENOTPUBLIC');
  });
});
