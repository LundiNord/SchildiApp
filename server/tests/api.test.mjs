// Tests of the server's access rules and hooks against a real PocketBase.
// Run by CI (.github/workflows/ci.yml, job "server"); locally:
//   ./pocketbase migrate up --dir=/tmp/pbtest --migrationsDir=server/pb_migrations
//   ./pocketbase superuser upsert admin@test.local testpassword123 --dir=/tmp/pbtest
//   SIGNUP_CODE=ersti-code TUTOR_SIGNUP_CODE=tutor-code ./pocketbase serve --dir=/tmp/pbtest \
//     --migrationsDir=server/pb_migrations --hooksDir=server/pb_hooks
//   PB_TEST_URL=http://127.0.0.1:8090 node --test server/tests/*.test.mjs
// The database must be fresh: the tests create accounts with fixed e-mail addresses.

import assert from 'node:assert/strict';
import { before, describe, it } from 'node:test';

const BASE = process.env.PB_TEST_URL ?? 'http://127.0.0.1:8090';
const SUPERUSER = { email: process.env.PB_TEST_SUPERUSER ?? 'admin@test.local', password: process.env.PB_TEST_SUPERUSER_PASSWORD ?? 'testpassword123' };
const ERSTI_CODE = process.env.SIGNUP_CODE ?? 'ersti-code';
const TUTOR_CODE = process.env.TUTOR_SIGNUP_CODE ?? 'tutor-code';
const PASSWORD = 'password1234';

async function api(method, path, { token, body, headers } = {}) {
  const res = await fetch(`${BASE}/api/${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: token } : {}), ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let json;
  try {
    json = text ? JSON.parse(text) : undefined;
  } catch {
    json = text;
  }
  return { status: res.status, json };
}

const ok = (res, what) => assert.ok(res.status >= 200 && res.status < 300, `${what}: ${res.status} ${JSON.stringify(res.json)}`);
const refused = (res, what) => assert.ok(res.status >= 400, `${what} should be refused, got ${res.status} ${JSON.stringify(res.json)}`);
const filter = (expr) => encodeURIComponent(expr);

async function signup(name, code, extra = {}, headers = undefined) {
  const email = `${name.toLowerCase()}@test.local`;
  return api('POST', 'collections/users/records', {
    body: { name, email, password: PASSWORD, passwordConfirm: PASSWORD, activationCode: code, ...extra },
    headers,
  });
}

async function login(email, password = PASSWORD) {
  const res = await api('POST', 'collections/users/auth-with-password', { body: { identity: email, password } });
  ok(res, `login ${email}`);
  return { token: res.json.token, ...res.json.record };
}

async function account(name, code) {
  ok(await signup(name, code), `sign-up ${name}`);
  return login(`${name.toLowerCase()}@test.local`);
}

let su; // superuser token
let ersti1, ersti2, ersti3, tutor, admin, admin2;
let infos, alle;

before(async () => {
  const res = await api('POST', 'collections/_superusers/auth-with-password', {
    body: { identity: SUPERUSER.email, password: SUPERUSER.password },
  });
  ok(res, 'superuser login');
  su = res.json.token;

  ersti1 = await account('Ersti1', ERSTI_CODE);
  ersti2 = await account('Ersti2', ERSTI_CODE);
  ersti3 = await account('Ersti3', ERSTI_CODE);
  tutor = await account('Tutor1', TUTOR_CODE);
  // Admins are only made in the dashboard (by a superuser)
  for (const name of ['Admin1', 'Admin2']) {
    ok(
      await api('POST', 'collections/users/records', {
        token: su,
        body: { name, email: `${name.toLowerCase()}@test.local`, password: PASSWORD, passwordConfirm: PASSWORD, role: 'admin' },
      }),
      `create ${name}`,
    );
  }
  admin = await login('admin1@test.local');
  admin2 = await login('admin2@test.local');

  const chats = await api('GET', 'collections/chats/records?perPage=50', { token: ersti1.token });
  ok(chats, 'list chats');
  infos = chats.json.items.find((c) => c.kind === 'broadcast');
  alle = chats.json.items.find((c) => c.kind === 'open');
  assert.ok(infos && alle, 'the "Infos" and "Alle" chats exist');
});

describe('sign-up with an activation code', () => {
  it('refuses sign-up without a code or with a wrong one', async () => {
    refused(await signup('NoCode', ''), 'sign-up without code');
    const wrong = await signup('WrongCode', 'not-the-code');
    refused(wrong, 'sign-up with a wrong code');
    // The app shows this message (src/store/ophase-store.tsx, describeError); the field is marked too
    assert.equal(wrong.json?.message, 'Der Aktivierungscode stimmt nicht.');
    assert.ok(wrong.json?.data?.activationCode, 'the activation code field is marked');
  });

  it('makes Ersti-code accounts Erstis and tutor-code accounts tutors', () => {
    assert.equal(ersti1.role, 'ersti');
    assert.equal(tutor.role, 'tutor');
  });

  it('never lets the sign-up request choose its own role', async () => {
    const res = await signup('Sneaky', ERSTI_CODE, { role: 'admin' });
    if (res.status < 300) assert.equal(res.json.role, 'ersti');
    const res2 = await signup('Sneaky2', ERSTI_CODE, { role: 'tutor' });
    if (res2.status < 300) assert.equal(res2.json.role, 'ersti');
  });

  it('hands the sign-up codes for the QR codes only to admins', async () => {
    refused(await api('GET', 'schildi/signup-codes'), 'without login');
    for (const who of [ersti1, tutor]) {
      const res = await api('GET', 'schildi/signup-codes', { token: who.token });
      assert.equal(res.status, 403, `as ${who.name}`);
    }
    for (const token of [admin.token, su]) {
      const res = await api('GET', 'schildi/signup-codes', { token });
      ok(res, 'as admin');
      assert.deepEqual(res.json, { ersti: ERSTI_CODE, tutor: TUTOR_CODE, webAppUrl: '' });
    }
  });

  it('gives every account a secret QR code', () => {
    assert.match(ersti1.qrCode ?? '', /^\w{16}$/);
    assert.notEqual(ersti1.qrCode, ersti2.qrCode);
  });
});

describe('accounts', () => {
  it("doesn't let anyone change their own role", async () => {
    refused(await api('PATCH', `collections/users/records/${ersti1.id}`, { token: ersti1.token, body: { role: 'tutor' } }), 'Ersti makes themself a tutor');
    refused(await api('PATCH', `collections/users/records/${tutor.id}`, { token: tutor.token, body: { role: 'admin' } }), 'tutor makes themself an admin');
    const me = await api('GET', `collections/users/records/${ersti1.id}`, { token: ersti1.token });
    assert.equal(me.json.role, 'ersti');
  });

  it('keeps Erstis apart until they share a chat', async () => {
    const res = await api('GET', `collections/users/records?perPage=200&filter=${filter('role = "ersti"')}`, { token: ersti3.token });
    ok(res, 'list users');
    assert.deepEqual(res.json.items.map((u) => u.id), [ersti3.id]);
  });

  it('shows tutors everyone, and nobody the e-mail addresses of others', async () => {
    const res = await api('GET', 'collections/users/records?perPage=200', { token: tutor.token });
    ok(res, 'tutor lists users');
    const other = res.json.items.find((u) => u.id === ersti1.id);
    assert.ok(other, 'tutor sees the Ersti');
    assert.ok(!other.email, 'e-mail stays hidden');
  });

  it('lets admins delete tutors and Erstis but not other admins; tutors delete nobody', async () => {
    const victim = await account('Victim', ERSTI_CODE);
    refused(await api('DELETE', `collections/users/records/${victim.id}`, { token: tutor.token }), 'tutor deletes an Ersti');
    refused(await api('DELETE', `collections/users/records/${victim.id}`, { token: ersti1.token }), 'Ersti deletes an Ersti');
    ok(await api('DELETE', `collections/users/records/${victim.id}`, { token: admin.token }), 'admin deletes an Ersti');
    refused(await api('DELETE', `collections/users/records/${admin2.id}`, { token: admin.token }), 'admin deletes an admin');
  });
});

describe('week plan and announcements', () => {
  it('are public to read', async () => {
    const events = await api('GET', 'collections/events/records');
    ok(events, 'anonymous list events');
    const news = await api('GET', 'collections/announcements/records');
    ok(news, 'anonymous list announcements');
  });

  it('are only written by tutors and admins', async () => {
    refused(await api('POST', 'collections/events/records', { body: { title: 'Anon', day: 0 } }), 'anonymous creates an event');
    refused(await api('POST', 'collections/events/records', { token: ersti1.token, body: { title: 'Ersti', day: 0 } }), 'Ersti creates an event');
    ok(await api('POST', 'collections/events/records', { token: tutor.token, body: { title: 'Tutor event', day: 1, start: '10:00' } }), 'tutor creates an event');
    refused(
      await api('POST', 'collections/events/records', { token: tutor.token, body: { title: 'Bad time', day: 1, start: '25:00' } }),
      'event with an invalid time',
    );
    refused(await api('POST', 'collections/announcements/records', { token: ersti1.token, body: { text: 'Hi' } }), 'Ersti posts news');
  });

  it('keeps tasks among tutors', async () => {
    ok(await api('POST', 'collections/tasks/records', { token: tutor.token, body: { title: 'Buy snacks' } }), 'tutor creates a task');
    const res = await api('GET', 'collections/tasks/records', { token: ersti1.token });
    assert.equal(res.json?.items?.length ?? 0, 0);
  });
});

describe('tickets', () => {
  let offer;

  before(async () => {
    const res = await api('POST', 'collections/ticket_offers/records', { token: admin.token, body: { title: 'Bouldern', priceCents: 800 } });
    ok(res, 'admin creates an offer');
    offer = res.json;
  });

  it('lets only admins create offers and change prices', async () => {
    refused(await api('POST', 'collections/ticket_offers/records', { token: tutor.token, body: { title: 'X', priceCents: 1 } }), 'tutor creates an offer');
    refused(
      await api('PATCH', `collections/ticket_offers/records/${offer.id}`, { token: tutor.token, body: { priceCents: 1 } }),
      'tutor changes the price',
    );
    ok(await api('PATCH', `collections/ticket_offers/records/${offer.id}`, { token: tutor.token, body: { capacity: 20 } }), 'tutor sets the capacity');
    refused(await api('DELETE', `collections/ticket_offers/records/${offer.id}`, { token: tutor.token }), 'tutor deletes the offer');
  });

  it('sells no more tickets than the capacity', async () => {
    const res = await api('POST', 'collections/ticket_offers/records', { token: admin.token, body: { title: 'Kneipe', priceCents: 0, capacity: 1 } });
    ok(res, 'admin creates a small offer');
    const ticket = (code) => ({ offer: res.json.id, holderName: code, code, paid: false });
    ok(await api('POST', 'collections/tickets/records', { token: tutor.token, body: ticket('CAP001') }), 'first ticket');
    const full = await api('POST', 'collections/tickets/records', { token: tutor.token, body: ticket('CAP002') });
    refused(full, 'ticket past the capacity');
    assert.equal(full.json?.message, 'Dieses Angebot ist ausverkauft.');
  });

  it('shows Erstis only their own tickets, and anonymous visitors none', async () => {
    const ticket = { offer: offer.id, user: ersti1.id, holderName: 'Ersti1', code: 'ABC123', paid: true, collectedBy: tutor.id };
    refused(await api('POST', 'collections/tickets/records', { token: ersti1.token, body: { ...ticket, code: 'SELF01' } }), 'Ersti issues a ticket');
    ok(await api('POST', 'collections/tickets/records', { token: tutor.token, body: ticket }), 'tutor sells a ticket');

    const own = await api('GET', 'collections/tickets/records', { token: ersti1.token });
    assert.deepEqual(own.json.items.map((t) => t.code), ['ABC123']);
    const other = await api('GET', 'collections/tickets/records', { token: ersti2.token });
    assert.equal(other.json.items.length, 0);
    const anon = await api('GET', 'collections/tickets/records');
    assert.equal(anon.json?.items?.length ?? 0, 0);
    refused(
      await api('PATCH', `collections/tickets/records/${own.json.items[0].id}`, { token: ersti1.token, body: { checkedIn: true } }),
      'Ersti checks themself in',
    );
  });

  it('writes amount and collector on payment, which nobody can forge or change later', async () => {
    const res = await api('POST', 'collections/tickets/records', {
      token: tutor.token,
      body: { offer: offer.id, user: ersti2.id, holderName: 'Ersti2', code: 'PAY001', paid: true, collectedBy: tutor.id, paidCents: 1, collectorName: 'Fake' },
    });
    ok(res, 'tutor sells a ticket');
    assert.equal(res.json.paidCents, 800, 'the price of the offer');
    assert.equal(res.json.collectorName, 'Tutor1');

    // A later price change doesn't touch tickets already paid
    ok(await api('PATCH', `collections/ticket_offers/records/${offer.id}`, { token: admin.token, body: { priceCents: 1000 } }), 'admin raises the price');
    const again = await api('PATCH', `collections/tickets/records/${res.json.id}`, { token: tutor.token, body: { paidCents: 0, collectorName: 'X', checkedIn: true } });
    ok(again, 'tutor checks the ticket in');
    assert.equal(again.json.paidCents, 800);
    assert.equal(again.json.collectorName, 'Tutor1');

    const unpaid = await api('PATCH', `collections/tickets/records/${res.json.id}`, { token: tutor.token, body: { paid: false } });
    ok(unpaid, 'tutor marks it unpaid');
    assert.equal(unpaid.json.paidCents, 0);
    assert.equal(unpaid.json.collectorName, '');
    const repaid = await api('PATCH', `collections/tickets/records/${res.json.id}`, { token: tutor.token, body: { paid: true } });
    assert.equal(repaid.json.paidCents, 1000, 'paid again, at the price then');
  });

  it("keeps offers with paid tickets, even for superusers", async () => {
    const res = await api('DELETE', `collections/ticket_offers/records/${offer.id}`, { token: su });
    assert.equal(res.status, 400);
    assert.match(res.json.message, /bezahlte Tickets/);
    const empty = await api('POST', 'collections/ticket_offers/records', { token: admin.token, body: { title: 'Leer', priceCents: 100 } });
    ok(empty, 'admin creates another offer');
    ok(await api('DELETE', `collections/ticket_offers/records/${empty.json.id}`, { token: admin.token }), 'admin deletes an offer without tickets');
  });

  it('keeps paid tickets of deleted accounts without the name, and deletes unpaid ones', async () => {
    const leaver = await account('Leaver', ERSTI_CODE);
    const sell = (code, paid) =>
      api('POST', 'collections/tickets/records', {
        token: tutor.token,
        body: { offer: offer.id, user: leaver.id, holderName: 'Leaver', code, paid, collectedBy: paid ? tutor.id : '' },
      });
    const paid = await sell('LEAVE1', true);
    const unpaid = await sell('LEAVE2', false);
    ok(paid, 'paid ticket');
    ok(unpaid, 'unpaid ticket');
    ok(await api('DELETE', `collections/users/records/${leaver.id}`, { token: leaver.token }), 'the Ersti deletes their account');

    const kept = await api('GET', `collections/tickets/records/${paid.json.id}`, { token: su });
    ok(kept, 'the paid ticket stays');
    assert.equal(kept.json.user, '');
    assert.equal(kept.json.holderName, 'Gelöschtes Konto');
    assert.equal(kept.json.paidCents, 1000);
    assert.equal((await api('GET', `collections/tickets/records/${unpaid.json.id}`, { token: su })).status, 404, 'the unpaid one is gone');
  });
});

describe('tickets paid with PayPal', () => {
  let offer;

  before(async () => {
    const res = await api('POST', 'collections/ticket_offers/records', { token: admin.token, body: { title: 'Kneipentour', priceCents: 1200, capacity: 2 } });
    ok(res, 'admin creates an offer');
    offer = res.json;
  });

  it('gives logged-in accounts the PayPal link', async () => {
    const res = await api('GET', 'schildi/tickets/paypal', { token: ersti3.token });
    ok(res, 'Ersti asks for the link');
    assert.equal(res.json.link, process.env.PAYPAL_LINK ?? 'https://paypal.me/schildi-test');
    refused(await api('GET', 'schildi/tickets/paypal'), 'anonymous visitor asks for the link');
  });

  it('lets an Ersti reserve one ticket, with a server-made code, and cancel it while unpaid', async () => {
    refused(await api('POST', 'schildi/tickets/paypal', { body: { offer: offer.id } }), 'anonymous reservation');
    const res = await api('POST', 'schildi/tickets/paypal', { token: ersti3.token, body: { offer: offer.id, paid: true, code: 'MINE01' } });
    ok(res, 'Ersti reserves with PayPal');
    assert.equal(res.json.user, ersti3.id);
    assert.equal(res.json.holderName, 'Ersti3');
    assert.equal(res.json.paid, false);
    assert.equal(res.json.paypal, true);
    const until = Date.parse(res.json.paypalUntil.replace(' ', 'T'));
    assert.ok(Math.abs(until - (Date.now() + 4 * 3600 * 1000)) < 60 * 1000, 'holds the place for 4 hours');
    assert.equal(res.json.paypalReminded, false);
    assert.match(res.json.code, /^[A-Z2-9]{10}$/);

    const again = await api('POST', 'schildi/tickets/paypal', { token: ersti3.token, body: { offer: offer.id } });
    assert.equal(again.json.id, res.json.id, 'a second tap gives the same ticket');

    refused(
      await api('PATCH', `collections/tickets/records/${res.json.id}`, { token: ersti3.token, body: { paid: true } }),
      'Ersti marks it paid',
    );
    refused(await api('DELETE', `collections/tickets/records/${res.json.id}`, { token: ersti2.token }), 'another Ersti cancels it');
    ok(await api('DELETE', `collections/tickets/records/${res.json.id}`, { token: ersti3.token }), 'Ersti cancels the reservation');
  });

  it('lets only admins confirm PayPal payments, and nobody set the PayPal mark', async () => {
    const res = await api('POST', 'schildi/tickets/paypal', { token: ersti3.token, body: { offer: offer.id } });
    ok(res, 'Ersti reserves again');
    const id = res.json.id;

    const longer = await api('PATCH', `collections/tickets/records/${id}`, {
      token: tutor.token,
      body: { paypalUntil: '2099-01-01 00:00:00.000Z', paypalReminded: true },
    });
    ok(longer, 'tutor saves the ticket with a later time limit');
    assert.equal(longer.json.paypalUntil, res.json.paypalUntil, 'the time limit is the server\'s');
    assert.equal(longer.json.paypalReminded, false);

    const byTutor = await api('PATCH', `collections/tickets/records/${id}`, {
      token: tutor.token,
      body: { paid: true, method: 'paypal', collectedBy: tutor.id },
    });
    assert.equal(byTutor.status, 403);
    assert.equal(byTutor.json.message, 'Nur Admins können PayPal-Zahlungen bestätigen.');

    const byAdmin = await api('PATCH', `collections/tickets/records/${id}`, {
      token: admin.token,
      body: { paid: true, method: 'paypal', collectedBy: admin.id },
    });
    ok(byAdmin, 'admin confirms the PayPal payment');
    assert.equal(byAdmin.json.paidCents, 1200);
    assert.equal(byAdmin.json.collectorName, 'Admin1');
    assert.equal(byAdmin.json.paypal, true);
    assert.equal(byAdmin.json.paypalUntil, '', 'a paid ticket no longer runs out');
    refused(await api('DELETE', `collections/tickets/records/${id}`, { token: ersti3.token }), 'Ersti cancels a paid ticket');

    const sold = await api('POST', 'collections/tickets/records', {
      token: tutor.token,
      body: { offer: offer.id, holderName: 'Kim', code: 'NOPP01', paid: false, paypal: true },
    });
    ok(sold, 'tutor reserves a ticket');
    assert.equal(sold.json.paypal, false, 'the PayPal mark is the server\'s');
  });

  it('refuses reservations when the offer is full or has no price', async () => {
    const full = await api('POST', 'schildi/tickets/paypal', { token: ersti2.token, body: { offer: offer.id } });
    assert.equal(full.status, 400);
    assert.equal(full.json.message, 'Dieses Angebot ist ausverkauft.');
    const free = await api('POST', 'collections/ticket_offers/records', { token: admin.token, body: { title: 'Frei', priceCents: 0 } });
    const res = await api('POST', 'schildi/tickets/paypal', { token: ersti2.token, body: { offer: free.json.id } });
    assert.equal(res.status, 400);
    assert.equal(res.json.message, 'Für dieses Angebot steht noch kein Preis fest.');
    const none = await api('POST', 'schildi/tickets/paypal', { token: ersti2.token, body: { offer: 'nope' } });
    assert.equal(none.json.message, 'Dieses Angebot gibt es nicht.');
  });
});

describe('chat messages', () => {
  it('are posted only as yourself', async () => {
    const msg = { chat: alle.id, text: 'Hallo', author: ersti1.id, authorName: ersti1.name };
    ok(await api('POST', 'collections/messages/records', { token: ersti1.token, body: msg }), 'Ersti writes in "Alle"');
    refused(await api('POST', 'collections/messages/records', { token: ersti1.token, body: { ...msg, authorName: 'Tutor1' } }), 'fake author name');
    refused(await api('POST', 'collections/messages/records', { token: ersti1.token, body: { ...msg, author: ersti2.id } }), 'fake author');
    refused(await api('POST', 'collections/messages/records', { token: ersti1.token, body: { ...msg, authorIsTutor: true } }), 'fake tutor badge');
    refused(await api('POST', 'collections/messages/records', { body: msg }), 'anonymous message');
  });

  it('in "Infos" come from tutors only', async () => {
    const res = await api('POST', 'collections/messages/records', {
      token: ersti1.token,
      body: { chat: infos.id, text: 'Hi', author: ersti1.id, authorName: ersti1.name },
    });
    assert.equal(res.status, 403);
    assert.equal(res.json.message, 'Hier schreiben nur Tutor:innen.');
    ok(
      await api('POST', 'collections/messages/records', {
        token: tutor.token,
        body: { chat: infos.id, text: 'Morgen 9 Uhr', author: tutor.id, authorName: tutor.name, authorIsTutor: true },
      }),
      'tutor writes in "Infos"',
    );
  });
});

describe('direct chats and groups', () => {
  let direct;

  it('need a scanned QR code for people you share no chat with', async () => {
    const body = { kind: 'direct', members: [ersti1.id, ersti2.id], createdBy: ersti1.id };
    const without = await api('POST', 'collections/chats/records', { token: ersti1.token, body });
    assert.equal(without.status, 403);
    refused(await api('POST', 'collections/chats/records', { token: ersti1.token, body: { ...body, qrCodes: { [ersti2.id]: 'wrong' } } }), 'wrong QR code');
    const res = await api('POST', 'collections/chats/records', { token: ersti1.token, body: { ...body, qrCodes: { [ersti2.id]: ersti2.qrCode } } });
    ok(res, 'direct chat with the scanned code');
    direct = res.json;
  });

  it('allow only one direct chat per pair', async () => {
    const res = await api('POST', 'collections/chats/records', {
      token: ersti2.token,
      body: { kind: 'direct', members: [ersti2.id, ersti1.id], createdBy: ersti2.id },
    });
    assert.equal(res.status, 400);
    assert.equal(res.json.message, 'Diese Direktnachricht gibt es schon.');
  });

  it('reach tutors without a QR code', async () => {
    ok(
      await api('POST', 'collections/chats/records', { token: ersti3.token, body: { kind: 'direct', members: [ersti3.id, tutor.id], createdBy: ersti3.id } }),
      'Ersti writes to a tutor',
    );
  });

  it("can't be started for others or as the shared chats", async () => {
    refused(
      await api('POST', 'collections/chats/records', { token: ersti3.token, body: { kind: 'direct', members: [ersti1.id, tutor.id], createdBy: ersti3.id } }),
      'direct chat without yourself',
    );
    refused(await api('POST', 'collections/chats/records', { token: ersti3.token, body: { kind: 'open', name: 'Mine', createdBy: ersti3.id } }), 'second open chat');
  });

  it('stay private to their members', async () => {
    ok(
      await api('POST', 'collections/messages/records', {
        token: ersti2.token,
        body: { chat: direct.id, text: 'psst', author: ersti2.id, authorName: ersti2.name },
      }),
      'member writes',
    );
    const outsider = await api('GET', `collections/messages/records?filter=${filter(`chat = "${direct.id}"`)}`, { token: ersti3.token });
    assert.equal(outsider.json.items.length, 0);
    const chats = await api('GET', 'collections/chats/records?perPage=50', { token: ersti3.token });
    assert.ok(!chats.json.items.some((c) => c.id === direct.id));
    const write = await api('POST', 'collections/messages/records', {
      token: ersti3.token,
      body: { chat: direct.id, text: 'me too', author: ersti3.id, authorName: ersti3.name },
    });
    assert.equal(write.status, 403);
    // Sharing a chat makes the two visible to each other
    const users = await api('GET', `collections/users/records?filter=${filter(`id = "${ersti2.id}"`)}`, { token: ersti1.token });
    assert.equal(users.json.items.length, 1);
  });

  it('are changed only by their creator; others may leave', async () => {
    const res = await api('POST', 'collections/chats/records', {
      token: tutor.token,
      body: { kind: 'group', name: 'Gruppe A', members: [tutor.id, ersti1.id, ersti2.id], createdBy: tutor.id },
    });
    ok(res, 'tutor creates a group');
    const group = res.json;
    refused(await api('PATCH', `collections/chats/records/${group.id}`, { token: ersti1.token, body: { name: 'Mine now' } }), 'member renames the group');
    refused(
      await api('PATCH', `collections/chats/records/${group.id}`, { token: ersti1.token, body: { members: [tutor.id, ersti1.id, ersti2.id, ersti3.id] } }),
      'member adds someone',
    );
    ok(await api('PATCH', `collections/chats/records/${group.id}`, { token: ersti2.token, body: { members: [tutor.id, ersti1.id] } }), 'member leaves');
    refused(await api('DELETE', `collections/chats/records/${group.id}`, { token: ersti1.token }), 'member deletes the group');
    refused(await api('DELETE', `collections/chats/records/${infos.id}`, { token: admin.token }), 'deleting "Infos"');
  });
});

describe('secret QR codes', () => {
  // Ersti1 and Ersti2 share a direct chat by now, so they see each other's accounts
  it('are seen only by their owner and by tutors and admins', async () => {
    const other = await api('GET', `collections/users/records/${ersti2.id}`, { token: ersti1.token });
    ok(other, 'Ersti sees a chat partner');
    assert.equal(other.json.qrCode, undefined, "a chat partner's code stays hidden");
    const tutors = await api('GET', `collections/users/records?filter=${filter(`id = "${tutor.id}"`)}`, { token: ersti1.token });
    assert.equal(tutors.json.items[0]?.qrCode, undefined, "a tutor's code stays hidden");
    const own = await api('GET', `collections/users/records/${ersti1.id}`, { token: ersti1.token });
    assert.equal(own.json.qrCode, ersti1.qrCode, 'own code');
    const refreshed = await api('POST', 'collections/users/auth-refresh', { token: ersti1.token });
    assert.equal(refreshed.json.record?.qrCode, ersti1.qrCode, 'own code after a refresh');
    for (const staff of [tutor, admin]) {
      const res = await api('GET', `collections/users/records/${ersti2.id}`, { token: staff.token });
      assert.equal(res.json.qrCode, ersti2.qrCode, `${staff.name} sees it for the ticket check`);
    }
  });

  it("can't be set or searched for by clients", async () => {
    // PocketBase ignores hidden fields in requests; the update rule refuses it as well
    const set = await api('PATCH', `collections/users/records/${ersti1.id}`, { token: ersti1.token, body: { qrCode: 'mine1234mine1234' } });
    const own = await api('GET', `collections/users/records/${ersti1.id}`, { token: ersti1.token });
    assert.ok(set.status >= 400 || own.json.qrCode === ersti1.qrCode, 'own code stays as the server made it');
    assert.equal(own.json.qrCode, ersti1.qrCode);
    const res = await api('GET', `collections/users/records?filter=${filter(`qrCode = "${ersti2.qrCode}"`)}`, { token: ersti1.token });
    assert.ok(res.status >= 400 || res.json.items.length === 0, 'no search by code');
  });
});

describe('polls', () => {
  let poll;
  const getPoll = async () => (await api('GET', `collections/polls/records/${poll.id}`, { token: tutor.token })).json;
  const vote = (who, option) =>
    api('POST', 'collections/poll_votes/records', { token: who.token, body: { poll: poll.id, user: who.id, option } });

  it('are started by tutors and admins only, with 2 to 6 answers', async () => {
    const body = { chat: alle.id, question: 'Pizza oder Döner?', options: ['Pizza', 'Döner'] };
    refused(await api('POST', 'collections/polls/records', { token: ersti1.token, body: { ...body, createdBy: ersti1.id } }), 'Ersti starts a poll');
    const one = await api('POST', 'collections/polls/records', { token: tutor.token, body: { ...body, options: ['Pizza'], createdBy: tutor.id } });
    assert.equal(one.status, 400);
    const res = await api('POST', 'collections/polls/records', {
      token: tutor.token,
      body: { ...body, createdBy: tutor.id, counts: [5, 5], voters: 10 },
    });
    ok(res, 'tutor starts a poll');
    poll = res.json;
    assert.deepEqual(poll.counts, [0, 0]);
    assert.equal(poll.voters, 0);
  });

  it('count votes on the server, and let people change them', async () => {
    ok(await vote(ersti1, 1), 'Ersti1 votes');
    ok(await vote(ersti2, 1), 'Ersti2 votes');
    assert.deepEqual((await getPoll()).counts, [0, 2]);
    refused(await vote(ersti1, 0), 'second vote by the same person');

    const mine = await api('GET', 'collections/poll_votes/records', { token: ersti1.token });
    assert.equal(mine.json.items.length, 1);
    ok(await api('PATCH', `collections/poll_votes/records/${mine.json.items[0].id}`, { token: ersti1.token, body: { option: 0 } }), 'change vote');
    const after = await getPoll();
    assert.deepEqual(after.counts, [1, 1]);
    assert.equal(after.voters, 2);
  });

  it('keep votes anonymous', async () => {
    const others = await api('GET', 'collections/poll_votes/records', { token: tutor.token });
    assert.equal(others.json.items.length, 0);
  });

  it('refuse votes for answers that do not exist or in someone else\'s name', async () => {
    const res = await vote(ersti3, 5);
    assert.equal(res.status, 400);
    assert.equal(res.json.message, 'Diese Antwort gibt es nicht.');
    refused(await api('POST', 'collections/poll_votes/records', { token: ersti3.token, body: { poll: poll.id, user: ersti2.id, option: 0 } }), 'vote for someone else');
  });

  it('keep their totals, and take no votes once closed', async () => {
    refused(await api('PATCH', `collections/polls/records/${poll.id}`, { token: tutor.token, body: { counts: [9, 9] } }), 'change the totals');
    refused(await api('PATCH', `collections/polls/records/${poll.id}`, { token: ersti1.token, body: { closed: true } }), 'Ersti closes the poll');
    ok(await api('PATCH', `collections/polls/records/${poll.id}`, { token: tutor.token, body: { closed: true } }), 'tutor closes the poll');
    const res = await vote(ersti3, 0);
    assert.equal(res.status, 400);
    assert.equal(res.json.message, 'Diese Umfrage ist schon geschlossen.');
  });
});

describe('planning answers', () => {
  it('are seen only by the Ersti and admins', async () => {
    ok(
      await api('POST', 'collections/preferences/records', { token: ersti1.token, body: { user: ersti1.id, alcohol: 'no', diet: 'vegan', note: '' } }),
      'Ersti answers',
    );
    refused(
      await api('POST', 'collections/preferences/records', { token: ersti2.token, body: { user: ersti1.id, alcohol: 'yes', diet: 'all' } }),
      'answers for someone else',
    );
    const count = async (who) => (await api('GET', 'collections/preferences/records', { token: who.token })).json?.items?.length ?? 0;
    assert.equal(await count(ersti1), 1);
    assert.equal(await count(ersti2), 0);
    assert.equal(await count(tutor), 0);
    assert.equal(await count(admin), 1);
  });
});

describe('push notifications', () => {
  // Stands in for the push container (server/push): records what PocketBase hands over
  const received = [];
  let fake;
  const PUSH_PORT = Number(process.env.PB_TEST_PUSH_PORT ?? 8099);
  const PUSH_SECRET = process.env.PB_TEST_PUSH_SECRET ?? 'test-push-secret';
  const endpoint = (name) => `https://fcm.googleapis.com/fcm/send/${name}`;
  const subscribe = (who, name, extra = {}) =>
    api('POST', 'collections/push_subscriptions/records', {
      token: who.token,
      body: { user: who.id, endpoint: endpoint(name), p256dh: 'BKey', auth: 'auth', lang: 'de', ...extra },
    });
  const write = (who, chatId, text, extra = {}) =>
    api('POST', 'collections/messages/records', {
      token: who.token,
      body: { chat: chatId, text, author: who.id, authorName: who.name, ...extra },
    });
  /** Notifications handed over for one message, found by its text */
  async function sentFor(text) {
    for (let i = 0; i < 40; i++) {
      const hit = received.filter((n) => n.payload.body.endsWith(text));
      if (hit.length) return hit;
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    return [];
  }

  before(async () => {
    const http = await import('node:http');
    fake = http.createServer((req, res) => {
      let body = '';
      req.on('data', (c) => (body += c));
      req.on('end', () => {
        if (req.headers.authorization === `Bearer ${PUSH_SECRET}`) received.push(...JSON.parse(body).notifications);
        res.writeHead(202).end('{}');
      });
    });
    await new Promise((resolve) => fake.listen(PUSH_PORT, '127.0.0.1', resolve));
  });

  it('hands out the public key', async () => {
    const res = await api('GET', 'schildi/push/key');
    ok(res, 'get the key');
    assert.ok(res.json.publicKey, 'push is set up in the test server');
    assert.equal(res.json.android, true, 'Android push is set up in the test server');
  });

  it('accepts only the push services of the browsers, as yourself', async () => {
    const bad = await api('POST', 'collections/push_subscriptions/records', {
      token: ersti1.token,
      body: { user: ersti1.id, endpoint: 'http://127.0.0.1:8090/api/health', p256dh: 'k', auth: 'a' },
    });
    assert.equal(bad.status, 400);
    assert.equal(bad.json.message, 'Dieser Push-Dienst wird nicht unterstützt.');
    refused(
      await api('POST', 'collections/push_subscriptions/records', {
        token: ersti1.token,
        body: { user: ersti2.id, endpoint: endpoint('x'), p256dh: 'k', auth: 'a' },
      }),
      'subscribe someone else',
    );
    ok(await subscribe(ersti2, 'ersti2'), 'Ersti2 subscribes');
    ok(await subscribe(ersti3, 'ersti3', { alle: true, lang: 'en' }), 'Ersti3 subscribes, also for "Alle"');
    ok(await subscribe(tutor, 'tutor'), 'tutor subscribes');
    const mine = await api('GET', 'collections/push_subscriptions/records', { token: ersti1.token });
    assert.equal(mine.json.items.length, 0, "nobody sees other people's subscriptions");
    refused(
      await api('PATCH', `collections/push_subscriptions/records/${(await api('GET', 'collections/push_subscriptions/records', { token: ersti2.token })).json.items[0].id}`, {
        token: ersti2.token,
        body: { endpoint: 'http://127.0.0.1/evil' },
      }),
      'change the endpoint afterwards',
    );
  });

  it('notifies the other person of a direct chat, not the author', async () => {
    const chats = await api('GET', `collections/chats/records?filter=${filter('kind = "direct"')}`, { token: ersti1.token });
    const direct = chats.json.items.find((c) => c.members.includes(ersti2.id));
    ok(await write(ersti1, direct.id, 'Kommst du heute?'), 'write');
    const sent = await sentFor('Kommst du heute?');
    assert.deepEqual(sent.map((n) => n.endpoint), [endpoint('ersti2')]);
    assert.equal(sent[0].payload.title, 'Ersti1');
    assert.equal(sent[0].payload.path, `/chat/${direct.id}`);
    assert.deepEqual(sent[0].keys, { p256dh: 'BKey', auth: 'auth' });
  });

  it('notifies everyone for "Infos", and for "Alle" only who asked for it', async () => {
    ok(await write(tutor, infos.id, 'Treffpunkt 9 Uhr', { authorIsTutor: true }), 'tutor writes in "Infos"');
    const news = await sentFor('Treffpunkt 9 Uhr');
    assert.deepEqual(news.map((n) => n.endpoint).sort(), [endpoint('ersti2'), endpoint('ersti3')]);
    assert.equal(news[0].payload.body, 'Tutor1: Treffpunkt 9 Uhr');

    ok(await write(ersti1, alle.id, 'Wer kommt mit?'), 'Ersti writes in "Alle"');
    const open = await sentFor('Wer kommt mit?');
    assert.deepEqual(open.map((n) => n.endpoint), [endpoint('ersti3')]);
  });

  it('gives a browser to whoever subscribed last', async () => {
    ok(await subscribe(ersti1, 'ersti2'), 'Ersti1 logs in on the same browser');
    const old = await api('GET', 'collections/push_subscriptions/records', { token: ersti2.token });
    assert.equal(old.json.items.length, 0);
  });

  it('takes Android app tokens without browser keys, and browsers only with them', async () => {
    const fcm = 'fcm:' + 'eAbc-123_xyz:APA91b'.padEnd(160, 'Q');
    const noKeys = await api('POST', 'collections/push_subscriptions/records', {
      token: ersti2.token,
      body: { user: ersti2.id, endpoint: endpoint('nokeys') },
    });
    assert.equal(noKeys.status, 400, 'a browser without keys');
    const short = await api('POST', 'collections/push_subscriptions/records', {
      token: ersti2.token,
      body: { user: ersti2.id, endpoint: 'fcm:x' },
    });
    assert.equal(short.status, 400, 'not a Firebase token');
    ok(
      await api('POST', 'collections/push_subscriptions/records', {
        token: ersti2.token,
        body: { user: ersti2.id, endpoint: fcm, p256dh: 'ignored', auth: 'ignored', lang: 'en' },
      }),
      'Ersti2 turns on push in the Android app',
    );
    ok(await write(tutor, infos.id, 'Bus fährt 8:15', { authorIsTutor: true }), 'tutor writes in "Infos"');
    const sent = await sentFor('Bus fährt 8:15');
    const android = sent.find((n) => n.endpoint === fcm);
    assert.ok(android, 'the app gets it');
    assert.equal(android.keys, undefined, 'no browser keys for the app');
    assert.equal(android.payload.title, 'Infos');
    assert.equal(android.payload.tag, `chat-${infos.id}`);
  });

  it('notifies about new announcements, not their author, and opens the news', async () => {
    ok(await subscribe(ersti1, 'ersti1-news', { news: true }), 'Ersti1 wants news');
    ok(await subscribe(admin, 'admin-news', { news: true, lang: 'en' }), 'admin wants news');
    ok(await subscribe(ersti2, 'ersti2-nonews', { news: false }), 'Ersti2 does not');
    ok(await api('POST', 'collections/announcements/records', { token: tutor.token, body: { text: 'Mensa heute zu' } }), 'tutor posts');
    const sent = await sentFor('Mensa heute zu');
    const byEndpoint = Object.fromEntries(sent.map((n) => [n.endpoint, n.payload]));
    assert.equal(byEndpoint[endpoint('ersti1-news')]?.path, '/ersti/news');
    assert.equal(byEndpoint[endpoint('ersti1-news')]?.title, 'Neuigkeiten');
    assert.equal(byEndpoint[endpoint('admin-news')]?.path, '/tutor/more', 'staff read news under "Mehr"');
    assert.equal(byEndpoint[endpoint('admin-news')]?.title, 'News');
    assert.equal(byEndpoint[endpoint('ersti2-nonews')], undefined);
    assert.equal(byEndpoint[endpoint('tutor')], undefined, 'not to the author');
  });

  it('removes subscriptions the push container reports as gone, with the shared secret only', async () => {
    const without = await api('POST', 'schildi/push/expired', { body: { endpoints: [endpoint('ersti3')] } });
    assert.equal(without.status, 403);
    const res = await fetch(`${BASE}/api/schildi/push/expired`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${PUSH_SECRET}` },
      body: JSON.stringify({ endpoints: [endpoint('ersti3')] }),
    });
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { removed: 1 });
    const left = await api('GET', 'collections/push_subscriptions/records', { token: ersti3.token });
    assert.equal(left.json.items.length, 0);
    fake.close();
  });
});

describe('live locations', () => {
  const inMinutes = (m) => new Date(Date.now() + m * 60 * 1000).toISOString();
  const share = (who, extra = {}) =>
    api('POST', 'collections/live_locations/records', {
      token: who.token,
      body: { id: who.id, user: who.id, lat: 49.01395, lng: 8.41966, accuracy: 8, until: inMinutes(60), label: ' Campus-Tour A ', ...extra },
    });

  it('lets only tutors share, and only as themselves', async () => {
    refused(await share(ersti1), 'an Ersti shares');
    refused(
      await api('POST', 'collections/live_locations/records', {
        token: tutor.token,
        body: { user: admin.id, lat: 49, lng: 8.4, until: inMinutes(30) },
      }),
      'a tutor shares for someone else',
    );
    const res = await share(tutor, { id: 'somethingelse12' });
    ok(res, 'tutor shares');
    assert.equal(res.json.id, tutor.id, 'the record has the tutor\'s id');
    assert.equal(res.json.name, 'Tutor1', 'name comes from the account');
    assert.equal(res.json.label, 'Campus-Tour A');
    refused(await share(tutor), 'a second record for the same tutor');
  });

  it('caps sharing at 3 hours and refuses past times and odd coordinates', async () => {
    const long = await share(admin, { until: inMinutes(4 * 60) });
    assert.equal(long.status, 400);
    assert.equal(long.json.message, 'Standort teilen geht höchstens 3 Stunden am Stück.');
    assert.equal((await share(admin, { until: inMinutes(-1) })).status, 400);
    refused(await share(admin, { lat: 91 }), 'latitude over 90');
  });

  it('shows live locations to every account, and lets only the tutor change or end them', async () => {
    const seen = await api('GET', 'collections/live_locations/records', { token: ersti2.token });
    ok(seen, 'Ersti lists');
    assert.deepEqual(seen.json.items.map((l) => l.user), [tutor.id]);
    const anon = await api('GET', 'collections/live_locations/records');
    assert.equal(anon.json.items?.length ?? 0, 0, 'not without login');
    refused(
      await api('PATCH', `collections/live_locations/records/${tutor.id}`, { token: admin.token, body: { lat: 48 } }),
      'someone else moves the point',
    );
    refused(await api('DELETE', `collections/live_locations/records/${tutor.id}`, { token: ersti2.token }), 'an Ersti ends it');
    ok(
      await api('PATCH', `collections/live_locations/records/${tutor.id}`, { token: tutor.token, body: { lat: 49.014, lng: 8.405 } }),
      'the tutor moves on',
    );
  });

  it('hides expired locations at once', async () => {
    // A superuser can set any time; the rules hide it from everyone else
    ok(
      await api('PATCH', `collections/live_locations/records/${tutor.id}`, {
        token: su,
        body: { until: new Date(Date.now() - 1000).toISOString() },
      }),
      'expire',
    );
    const seen = await api('GET', 'collections/live_locations/records', { token: ersti2.token });
    assert.equal(seen.json.items.length, 0);
    ok(await api('DELETE', `collections/live_locations/records/${tutor.id}`, { token: tutor.token }), 'the tutor ends it');
  });
});

describe('records without an owner', () => {
  it('can only be deleted by someone logged in: messages from Matrix', async () => {
    // Messages from the Matrix bridge have no author; a visitor's empty login id must not match it
    const res = await api('POST', 'collections/messages/records', {
      token: su,
      body: { chat: alle.id, text: 'Hallo aus Discord', authorName: 'Anna (Discord)' },
    });
    ok(res, 'bridge message');
    refused(await api('DELETE', `collections/messages/records/${res.json.id}`), 'visitor deletes a bridge message');
    refused(await api('DELETE', `collections/messages/records/${res.json.id}`, { token: ersti1.token }), 'Ersti deletes it');
    ok(await api('GET', `collections/messages/records/${res.json.id}`, { token: ersti1.token }), 'still there');
    ok(await api('DELETE', `collections/messages/records/${res.json.id}`, { token: tutor.token }), 'a tutor moderates it');
  });

  it('can only be changed by someone logged in: polls of deleted accounts', async () => {
    // A deleted creator leaves createdBy empty
    const res = await api('POST', 'collections/polls/records', {
      token: su,
      body: { chat: alle.id, question: 'Verwaist?', options: ['Ja', 'Nein'], counts: [0, 0], voters: 0 },
    });
    ok(res, 'poll without creator');
    refused(await api('PATCH', `collections/polls/records/${res.json.id}`, { body: { closed: true } }), 'visitor closes it');
    refused(await api('DELETE', `collections/polls/records/${res.json.id}`), 'visitor deletes it');
    ok(await api('DELETE', `collections/polls/records/${res.json.id}`, { token: admin.token }), 'an admin deletes it');
  });
});

describe('closed polls', () => {
  it("don't let votes be taken back, so their totals stay", async () => {
    const res = await api('POST', 'collections/polls/records', {
      token: tutor.token,
      body: { chat: alle.id, question: 'Kino?', options: ['Ja', 'Nein'], createdBy: tutor.id },
    });
    ok(res, 'tutor starts a poll');
    const vote = await api('POST', 'collections/poll_votes/records', {
      token: ersti3.token,
      body: { poll: res.json.id, user: ersti3.id, option: 0 },
    });
    ok(vote, 'Ersti3 votes');
    ok(await api('PATCH', `collections/polls/records/${res.json.id}`, { token: tutor.token, body: { closed: true } }), 'close');
    const back = await api('DELETE', `collections/poll_votes/records/${vote.json.id}`, { token: ersti3.token });
    assert.equal(back.status, 400);
    assert.equal(back.json.message, 'Diese Umfrage ist schon geschlossen.');
    const poll = await api('GET', `collections/polls/records/${res.json.id}`, { token: tutor.token });
    assert.deepEqual(poll.json.counts, [1, 0]);
  });
});

describe('push subscriptions of others', () => {
  it("aren't removed by a refused request for the same browser", async () => {
    const endpoint = 'https://updates.push.services.mozilla.com/wpush/v2/hunt-ersti2';
    const body = (user) => ({ user, endpoint, p256dh: 'BKey', auth: 'auth', lang: 'de' });
    ok(await api('POST', 'collections/push_subscriptions/records', { token: ersti2.token, body: body(ersti2.id) }), 'Ersti2 subscribes');
    refused(
      await api('POST', 'collections/push_subscriptions/records', { token: ersti1.token, body: body(ersti2.id) }),
      'Ersti1 subscribes in Ersti2\'s name',
    );
    refused(await api('POST', 'collections/push_subscriptions/records', { body: body(ersti2.id) }), 'visitor subscribes');
    const mine = await api('GET', `collections/push_subscriptions/records?filter=${filter(`endpoint = "${endpoint}"`)}`, {
      token: ersti2.token,
    });
    assert.equal(mine.json.items.length, 1, "Ersti2's subscription is still there");
  });
});

describe('password reset mail', () => {
  it('is not offered without WEB_APP_URL and e-mail set up', async () => {
    const res = await api('GET', 'schildi/mail');
    ok(res, 'ask');
    assert.deepEqual(res.json, { passwordReset: false });
  });
});

describe('guessing protection', () => {
  it('locks a login after 10 wrong passwords, and a correct one resets the count', async () => {
    const victim = await account('Guessed', ERSTI_CODE);
    const attempt = (password) => api('POST', 'collections/users/auth-with-password', { body: { identity: victim.email, password } });
    for (let i = 0; i < 9; i++) assert.equal((await attempt('wrong-' + i)).status, 400);
    ok(await attempt(PASSWORD), 'the owner logs in after 9 failures');
    for (let i = 0; i < 10; i++) assert.equal((await attempt('wrong-' + i)).status, 400);
    assert.equal((await attempt(PASSWORD)).status, 429, 'even the right password is refused now');
    // Upper case and spaces count as the same login name
    assert.equal((await attempt(' ' + victim.email.toUpperCase())).status, 429);
    await login('ersti1@test.local'); // other accounts are not affected
  });

  it('stops sign-up from an address after 30 wrong activation codes', async () => {
    // PocketBase takes the client address from the proxy's X-Forwarded-For (pb_migrations/1765401400_rate_limits.js),
    // so the tests use made-up addresses and the lock doesn't hit the other tests
    const from = (ip) => ({ 'X-Forwarded-For': ip });
    for (let i = 0; i < 30; i++) assert.equal((await signup(`Guess${i}`, `wrong-${i}`, {}, from('203.0.113.7'))).status, 400, `guess ${i + 1}`);
    assert.equal((await signup('LateErsti', ERSTI_CODE, {}, from('203.0.113.7'))).status, 429, 'even with the right code');
    ok(await signup('OtherErsti', ERSTI_CODE, {}, from('203.0.113.8')), 'sign-up from another address still works');
  });
});
