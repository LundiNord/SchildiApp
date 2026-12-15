// Unit tests of the helper files in server/pb_hooks (*_lib.js), without PocketBase.
// PocketBase's globals ($app, $os, $http, error classes, ...) are stand-ins here, so these run
// anywhere: node --test server/tests/hooks.test.mjs
// The hooks themselves, wired into a real PocketBase, are tested in api.test.mjs.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const HOOKS = join(dirname(fileURLToPath(import.meta.url)), '..', 'pb_hooks');

class ApiError extends Error {
  constructor(message, data) {
    super(message);
    this.data = data;
  }
}
class BadRequestError extends ApiError {}
class ForbiddenError extends ApiError {}
class TooManyRequestsError extends ApiError {}

/**
 * Loads a pb_hooks helper the way PocketBase's require() does, with the given globals.
 * require() inside the file loads other helpers with the same globals.
 */
function load(file, globals = {}) {
  const context = vm.createContext({
    __hooks: HOOKS,
    console: { log: () => {} },
    BadRequestError,
    ForbiddenError,
    TooManyRequestsError,
    $os: { getenv: () => '' },
    ...globals,
  });
  const cache = {};
  context.require = (path) => {
    const name = path.replace(`${HOOKS}/`, '');
    if (!cache[name]) {
      const module = { exports: {} };
      cache[name] = module;
      vm.runInContext(`(function (module, exports) {${readFileSync(join(HOOKS, name), 'utf8')}\n})`, context)(module, module.exports);
    }
    return cache[name].exports;
  };
  return context.require(`${HOOKS}/${file}`);
}

/** A stand-in for a PocketBase record */
function rec(fields = {}, { id = fields.id ?? 'rec1', isNew = false, original } = {}) {
  const data = { ...fields };
  return {
    id,
    data,
    get: (k) => data[k],
    set: (k, v) => (data[k] = v),
    getString: (k) => (data[k] === undefined || data[k] === null ? '' : String(data[k])),
    getBool: (k) => !!data[k],
    getInt: (k) => Number(data[k] ?? 0) | 0,
    getDateTime: (k) => ({ unix: () => Math.floor(Date.parse(data[k]) / 1000) }),
    isNew: () => isNew,
    original: () => original,
  };
}

const env = (vars) => ({ getenv: (name) => vars[name] ?? '' });

// A store like $app.store()
function memoryStore() {
  const map = new Map();
  return { get: (k) => map.get(k), set: (k, v) => map.set(k, v), remove: (k) => map.delete(k), map };
}

describe('reminders_lib: Berlin time', () => {
  const lib = load('reminders_lib.js');

  it('is UTC+1 in winter and UTC+2 in summer', () => {
    assert.deepEqual({ ...lib.berlin(Date.UTC(2026, 11, 12, 11, 0)) }, { date: '2026-12-12', minutes: 12 * 60 });
    assert.deepEqual({ ...lib.berlin(Date.UTC(2026, 9, 12, 7, 30)) }, { date: '2026-10-12', minutes: 9 * 60 + 30 });
  });

  it('switches at 01:00 UTC on the last Sundays of March and October', () => {
    // 29 March 2026 and 25 October 2026 are the last Sundays
    assert.equal(lib.berlin(Date.UTC(2026, 2, 29, 0, 59)).minutes, 1 * 60 + 59);
    assert.equal(lib.berlin(Date.UTC(2026, 2, 29, 1, 0)).minutes, 3 * 60);
    assert.equal(lib.berlin(Date.UTC(2026, 9, 25, 0, 59)).minutes, 2 * 60 + 59);
    assert.equal(lib.berlin(Date.UTC(2026, 9, 25, 1, 0)).minutes, 2 * 60);
  });

  it('moves to the next day after local midnight', () => {
    assert.deepEqual({ ...lib.berlin(Date.UTC(2026, 9, 11, 22, 30)) }, { date: '2026-10-12', minutes: 30 });
    assert.deepEqual({ ...lib.berlin(Date.UTC(2026, 11, 31, 23, 0)) }, { date: '2027-01-01', minutes: 0 });
  });

  it('counts days between dates, also across months and summer time', () => {
    assert.equal(lib.daysBetween('2026-10-12', '2026-10-12'), 0);
    assert.equal(lib.daysBetween('2026-10-12', '2026-10-16'), 4);
    assert.equal(lib.daysBetween('2026-10-30', '2026-11-02'), 3);
    assert.equal(lib.daysBetween('2026-10-12', '2026-10-11'), -1);
  });
});

describe('reminders_lib: event reminders', () => {
  // O-Phase starts Monday 12 October 2026; "now" is Tuesday (day 1) 09:30 in Berlin (07:30 UTC)
  const NOW = Date.UTC(2026, 9, 13, 7, 30);

  function setup({ start = '2026-10-12', events = [], subs = [] } = {}) {
    const queries = [];
    const sent = [];
    const finds = [];
    const $app = {
      findRecordsByFilter(collection, filter, _sort, _limit, _offset, params) {
        finds.push({ collection, filter, params });
        if (collection === 'ophase') return start ? [rec({ start })] : [];
        if (collection === 'events') return events.filter((e) => e.getInt('day') === params.day && e.getString('reminded') !== params.date);
        if (collection === 'push_subscriptions') return subs;
        return [];
      },
      db: () => ({
        newQuery: (sql) => ({ bind: (params) => ({ execute: () => queries.push({ sql, params }) }) }),
      }),
    };
    const $http = { send: (req) => (sent.push(JSON.parse(req.body).notifications), { statusCode: 202 }) };
    const lib = load('reminders_lib.js', {
      $app,
      $http,
      $os: env({ PUSH_URL: 'http://push:8080', PUSH_SECRET: 's' }),
    });
    return { lib, queries, sent, finds };
  }

  const event = (id, day, start, extra = {}) => rec({ day, start, title: `Event ${id}`, location: 'Audimax', reminded: '', ...extra }, { id });

  it('finds items starting 30 minutes from now, with a few minutes of slack', () => {
    const events = [
      event('exact', 1, '10:00'),
      event('late', 1, '09:56'), // a missed run: still within 5 minutes
      event('tooOld', 1, '09:55'),
      event('later', 1, '10:01'),
      event('otherDay', 2, '10:00'),
      event('done', 1, '10:00', { reminded: '2026-10-13' }),
    ];
    const { lib } = setup({ events });
    const due = lib.dueEvents(NOW);
    assert.equal(due.date, '2026-10-13');
    assert.deepEqual([...due.events.map((e) => e.id)].sort(), ['exact', 'late']);
  });

  it('does nothing without an O-Phase date or outside its week', () => {
    assert.equal(setup({ start: '' }).lib.dueEvents(NOW).events.length, 0);
    assert.equal(setup({ start: '2026-10-19', events: [event('e', 1, '10:00')] }).lib.dueEvents(NOW).events.length, 0);
    // Day 6 (Sunday after) is past the programme
    assert.equal(setup({ start: '2026-10-07', events: [event('e', 6, '10:00')] }).lib.dueEvents(NOW).events.length, 0);
  });

  it('marks the item first, then sends one reminder per device in its language', () => {
    const subs = [
      rec({ user: 'u1', endpoint: 'https://fcm.googleapis.com/fcm/send/a', p256dh: 'K', auth: 'A', lang: 'de' }),
      rec({ user: 'u2', endpoint: 'fcm:' + 'x'.repeat(40), p256dh: 'ignored', auth: 'ignored', lang: 'en' }),
    ];
    const { lib, queries, sent } = setup({ events: [event('ev1', 1, '10:00')], subs });
    assert.equal(lib.remindEvents(NOW), 1);
    assert.equal(queries.length, 1);
    assert.deepEqual({ ...queries[0].params }, { date: '2026-10-13', id: 'ev1' });
    assert.equal(sent.length, 1);
    const [de, en] = sent[0];
    assert.deepEqual(de, {
      endpoint: 'https://fcm.googleapis.com/fcm/send/a',
      keys: { p256dh: 'K', auth: 'A' },
      payload: { title: 'Event ev1', body: 'In 30 Minuten, 10:00 Uhr · Audimax', path: '/event/ev1', tag: 'event-ev1' },
    });
    assert.equal(en.keys, undefined, 'Android gets no browser keys');
    assert.equal(en.payload.body, 'In 30 minutes, 10:00 · Audimax');
  });

  it('sends nothing when no reminder is due', () => {
    const { lib, sent } = setup({ events: [event('ev1', 1, '12:00')] });
    assert.equal(lib.remindEvents(NOW), 0);
    assert.equal(sent.length, 0);
  });
});

describe('reminders_lib: news', () => {
  it('notifies devices that want news, linking Erstis to their news tab', () => {
    const sent = [];
    let filterParams;
    const $app = {
      findRecordsByFilter: (_c, _f, _s, _l, _o, params) => {
        filterParams = params;
        return [
          rec({ user: 'e1', endpoint: 'https://fcm.googleapis.com/fcm/send/e1', p256dh: 'K', auth: 'A', lang: 'de' }),
          rec({ user: 't1', endpoint: 'https://fcm.googleapis.com/fcm/send/t1', p256dh: 'K', auth: 'A', lang: 'en' }),
          rec({ user: 'gone', endpoint: 'https://fcm.googleapis.com/fcm/send/g', p256dh: 'K', auth: 'A', lang: 'xx' }),
        ];
      },
      findRecordById: (_c, id) => {
        if (id === 'gone') throw new Error('not found');
        return rec({ role: id === 'e1' ? 'ersti' : 'tutor' });
      },
    };
    const lib = load('reminders_lib.js', {
      $app,
      $http: { send: (req) => (sent.push(...JSON.parse(req.body).notifications), { statusCode: 202 }) },
      $os: env({ PUSH_URL: 'http://push:8080/', PUSH_SECRET: 's' }),
    });
    lib.announce(rec({ text: 'x'.repeat(300) }, { id: 'n1' }), 'author1');
    assert.deepEqual({ ...filterParams }, { author: 'author1' });
    assert.deepEqual(sent.map((n) => n.payload.path), ['/ersti/news', '/tutor/more', '/tutor/more']);
    assert.deepEqual(sent.map((n) => n.payload.title), ['Neuigkeiten', 'News', 'Neuigkeiten']);
    assert.equal(sent[0].payload.body.length, 180);
    assert.ok(sent[0].payload.body.endsWith('…'));
    assert.equal(sent[0].payload.tag, 'news-n1');
  });
});

describe('push_lib', () => {
  it('accepts only the push services of the browsers and Firebase tokens', () => {
    const lib = load('push_lib.js');
    for (const ok of [
      'https://fcm.googleapis.com/fcm/send/abc',
      'https://updates.push.services.mozilla.com/wpush/v2/abc',
      'https://web.push.apple.com/QK2',
      'https://wns2-db5p.notify.windows.com/w/?token=x',
      'https://FCM.googleapis.com/x',
      'fcm:' + 'a'.repeat(20),
    ]) {
      assert.equal(lib.isPushEndpoint(ok), true, ok);
    }
    for (const bad of [
      'http://fcm.googleapis.com/fcm/send/abc', // not https
      'https://fcm.googleapis.com.evil.example/x',
      'https://evil.example/fcm.googleapis.com',
      'https://fcm.googleapis.com:8443/x', // other port
      'https://user@fcm.googleapis.com/x',
      'https://push.apple.com.evil.example/x',
      'https://127.0.0.1/api',
      'fcm:short',
      'fcm:' + 'a'.repeat(901),
      'fcm:has spaces in it but is long enough',
      '',
      null,
      undefined,
    ]) {
      assert.equal(lib.isPushEndpoint(bad), false, String(bad));
    }
    assert.equal(lib.isFcmEndpoint('fcm:' + 'a'.repeat(20)), true);
    assert.equal(lib.isFcmEndpoint('https://fcm.googleapis.com/fcm/send/abc'), false);
  });

  it('accepts only addresses the push container also delivers to', async () => {
    // PocketBase checks subscriptions (push_lib.js), the container checks again before sending
    // (push/app.mjs): whatever PocketBase saves must not be dropped by the container later
    const container = await import('../push/app.mjs');
    const lib = load('push_lib.js');
    const endpoints = [
      'https://fcm.googleapis.com/fcm/send/abc',
      'https://updates.push.services.mozilla.com/wpush/v2/abc',
      'https://web.push.apple.com/QK2',
      'https://wns2-db5p.notify.windows.com/w/?token=x',
      'https://FCM.googleapis.com/x',
      'https://fcm.googleapis.com',
      'https://fcm.googleapis.com/',
      'https://fcm.googleapis.com.evil.example/x',
      'https://fcm.googleapis.com:443/x',
      'https://a.b.push.apple.com/x',
      'fcm:' + 'a'.repeat(20),
      'fcm:' + 'a'.repeat(19),
    ];
    for (const endpoint of endpoints) {
      if (!lib.isPushEndpoint(endpoint)) continue;
      const delivered = lib.isFcmEndpoint(endpoint) ? container.isFcmEndpoint(endpoint) : container.isPushEndpoint(endpoint);
      assert.equal(delivered, true, endpoint);
    }
  });

  it('titles notifications by chat kind, in the right language', () => {
    const lib = load('push_lib.js');
    const msg = rec({ authorName: 'Anna', text: 'Hallo' });
    const title = (kind, name, lang = 'de') => lib.notificationFor(rec({ kind, name }, { id: 'c1' }), msg, lang).title;
    assert.equal(title('direct', 'ignored'), 'Anna');
    assert.equal(title('broadcast', ''), 'Infos');
    assert.equal(title('open', ''), 'Alle');
    assert.equal(title('group', ''), 'Gruppe');
    assert.equal(title('group', '', 'en'), 'Group');
    assert.equal(title('group', '', 'fr'), 'Gruppe', 'unknown languages fall back to German');
    assert.equal(title('group', 'Lerngruppe LA'), 'Lerngruppe LA');

    const direct = lib.notificationFor(rec({ kind: 'direct' }, { id: 'c1' }), msg, 'de');
    assert.deepEqual({ ...direct }, { title: 'Anna', body: 'Hallo', path: '/chat/c1', tag: 'chat-c1' });
    const group = lib.notificationFor(rec({ kind: 'group' }, { id: 'c2' }), rec({ authorName: '', text: 'y'.repeat(200) }), 'de');
    assert.ok(group.body.startsWith('?: '), 'unknown authors show as "?"');
    assert.equal(group.body.length, 3 + 180);
  });

  it('picks the members of a chat except the author', () => {
    const calls = [];
    const lib = load('push_lib.js', {
      $app: {
        findRecordsByFilter: (_c, filter, _s, _l, _o, params) => {
          calls.push({ filter, params: { ...params } });
          return params.user ? [rec({ user: params.user })] : [rec({ user: 'all' })];
        },
      },
    });
    const out = lib.recipientsFor(rec({ kind: 'group', members: ['a', 'b', 'c'] }), 'b');
    assert.deepEqual([...out.map((s) => s.getString('user'))], ['a', 'c']);
    calls.length = 0;
    lib.recipientsFor(rec({ kind: 'open' }), 'b');
    assert.deepEqual(calls, [{ filter: 'user != {:author} && alle = true', params: { author: 'b' } }]);
    calls.length = 0;
    lib.recipientsFor(rec({ kind: 'broadcast' }), 'b');
    assert.deepEqual(calls, [{ filter: 'user != {:author}', params: { author: 'b' } }]);
    assert.equal(lib.recipientsFor(rec({ kind: 'group' }), 'b').length, 0, 'a chat without members');
  });

  it('hands notifications to the push container, and never throws', () => {
    const requests = [];
    const make = (vars, send = (req) => (requests.push(req), { statusCode: 202 })) =>
      load('push_lib.js', { $os: env(vars), $http: { send } });
    const n = [{ endpoint: 'e', payload: {} }];

    make({ PUSH_URL: 'http://push:8080/', PUSH_SECRET: 'sec' }).send(n);
    assert.equal(requests.length, 1);
    assert.equal(requests[0].url, 'http://push:8080/send');
    assert.equal(requests[0].headers.authorization, 'Bearer sec');
    assert.deepEqual(JSON.parse(requests[0].body), { notifications: n });

    make({ PUSH_URL: 'http://push:8080' }).send(n);
    make({ PUSH_SECRET: 'sec' }).send(n);
    make({ PUSH_URL: 'http://push:8080', PUSH_SECRET: 'sec' }).send([]);
    assert.equal(requests.length, 1, 'nothing goes out without URL, secret or notifications');

    const failing = make({ PUSH_URL: 'http://push:8080', PUSH_SECRET: 'sec' }, () => {
      throw new Error('connection refused');
    });
    assert.doesNotThrow(() => failing.send(n));
  });
});

describe('abuse_lib', () => {
  it('counts failures within the window, and forgets them after it or on clear', (t) => {
    t.mock.timers.enable({ apis: ['Date'], now: 1_000_000 });
    const store = memoryStore();
    // The mocked Date of this test, also inside the helper
    const lib = load('abuse_lib.js', { $app: { store: () => store }, Date });
    const WINDOW = 15 * 60 * 1000;
    assert.equal(lib.failures('k', WINDOW), 0);
    assert.equal(lib.fail('k', WINDOW), 1);
    assert.equal(lib.fail('k', WINDOW), 2);
    // Every failure starts the window again
    t.mock.timers.tick(WINDOW - 1);
    assert.equal(lib.fail('k', WINDOW), 3);
    t.mock.timers.tick(WINDOW - 1);
    assert.equal(lib.failures('k', WINDOW), 3);
    t.mock.timers.tick(2);
    assert.equal(lib.failures('k', WINDOW), 0);
    assert.equal(lib.fail('k', WINDOW), 1, 'a new window starts from one');
    lib.clear('k');
    assert.equal(lib.failures('k', WINDOW), 0);
    assert.equal(lib.failures('other', WINDOW), 0);
  });
});

describe('live_lib', () => {
  const event = (until, { superuser = false, auth = rec({ name: 'Tutor1' }), label = '  Tour A ' } = {}) => {
    const record = rec({ until: new Date(until).toISOString(), label, name: 'forged' });
    let next = 0;
    return { record, e: { record, auth, hasSuperuserAuth: () => superuser, next: () => next++ }, nexted: () => next };
  };

  it('takes the name from the account and trims the label', () => {
    const lib = load('live_lib.js');
    const { e, record, nexted } = event(Date.now() + 60 * 60 * 1000);
    lib.checkLive(e);
    assert.equal(record.getString('name'), 'Tutor1');
    assert.equal(record.getString('label'), 'Tour A');
    assert.equal(nexted(), 1);
  });

  it('allows up to 3 hours (and a minute of slack), nothing in the past', () => {
    const lib = load('live_lib.js');
    const H = 60 * 60 * 1000;
    assert.doesNotThrow(() => lib.checkLive(event(Date.now() + 3 * H + 30 * 1000).e));
    assert.throws(() => lib.checkLive(event(Date.now() + 3 * H + 2 * 60 * 1000).e), BadRequestError);
    assert.throws(() => lib.checkLive(event(Date.now() - 1000).e), BadRequestError);
    const none = event(Date.now());
    none.record.set('until', '');
    assert.throws(() => lib.checkLive(none.e), BadRequestError, 'no time at all');
  });

  it('lets superusers set anything', () => {
    const lib = load('live_lib.js');
    const { e, record, nexted } = event(Date.now() + 24 * 60 * 60 * 1000, { superuser: true });
    lib.checkLive(e);
    assert.equal(record.getString('name'), 'forged');
    assert.equal(nexted(), 1);
  });
});

describe('tickets_lib', () => {
  const lib = load('tickets_lib.js', {
    $app: {
      findRecordById: (collection, id) => {
        if (collection === 'ticket_offers' && id === 'offer1') return rec({ priceCents: 800 });
        if (collection === 'users' && id === 'tutor1') return rec({ name: 'Tutor1' });
        throw new Error('not found');
      },
    },
  });
  const run = (record, superuser = false) =>
    lib.setPayment({ record, requestInfo: () => ({ auth: { isSuperuser: () => superuser } }) });

  it('writes price and collector on payment, whatever the client sent', () => {
    const t = rec({ offer: 'offer1', paid: true, collectedBy: 'tutor1', paidCents: 1, collectorName: 'Fake' }, { isNew: true });
    run(t);
    assert.equal(t.getInt('paidCents'), 800);
    assert.equal(t.getString('collectorName'), 'Tutor1');
  });

  it('keeps the first payment when a paid ticket is saved again', () => {
    const before = rec({ paid: true, paidCents: 500, collectorName: 'Old Tutor' });
    const t = rec({ offer: 'offer1', paid: true, collectedBy: 'tutor1', paidCents: 0, collectorName: 'x' }, { original: before });
    run(t);
    assert.equal(t.getInt('paidCents'), 500);
    assert.equal(t.getString('collectorName'), 'Old Tutor');
  });

  it('clears the payment when marked unpaid, and copes with missing offers or tutors', () => {
    const unpaid = rec({ paid: false, paidCents: 800, collectorName: 'Tutor1' }, { original: rec({ paid: true }) });
    run(unpaid);
    assert.equal(unpaid.getInt('paidCents'), 0);
    assert.equal(unpaid.getString('collectorName'), '');
    const orphan = rec({ offer: 'gone', paid: true, collectedBy: 'gone' }, { isNew: true });
    run(orphan);
    assert.equal(orphan.getInt('paidCents'), 0);
    assert.equal(orphan.getString('collectorName'), '');
  });

  it('lets superusers correct records by hand', () => {
    const t = rec({ offer: 'offer1', paid: true, paidCents: 1, collectorName: 'Fix' }, { isNew: true });
    run(t, true);
    assert.equal(t.getInt('paidCents'), 1);
    assert.equal(t.getString('collectorName'), 'Fix');
  });

  it('keeps the PayPal fields the server set, and ends the time limit once paid', () => {
    const until = '2026-10-12 14:00:00.000Z';
    const before = rec({ paid: false, paypal: true, paypalUntil: until, paypalReminded: true });
    const edited = rec({ offer: 'offer1', paid: false, paypal: false, paypalUntil: '2099-01-01 00:00:00.000Z', paypalReminded: false }, { original: before });
    run(edited);
    assert.equal(edited.getBool('paypal'), true);
    assert.equal(edited.getString('paypalUntil'), until);
    assert.equal(edited.getBool('paypalReminded'), true);
    const sold = rec({ offer: 'offer1', paid: true, method: 'cash', collectedBy: 'tutor1', paypalUntil: until }, { original: before });
    run(sold);
    assert.equal(sold.getString('paypalUntil'), '', 'paid tickets never run out');
    const fresh = rec({ offer: 'offer1', paid: false, paypal: true, paypalUntil: until }, { isNew: true });
    run(fresh);
    assert.equal(fresh.getBool('paypal'), false);
    assert.equal(fresh.getString('paypalUntil'), '');
  });

  describe('expirePaypal', () => {
    const now = Date.parse('2026-10-12T12:00:00.000Z');
    const at = (minutes) => new Date(now + minutes * 60000).toISOString().replace('T', ' ');
    // A tiny stand-in for the filters expirePaypal uses
    function setup(tickets) {
      const saved = [];
      const deleted = [];
      const sent = [];
      const subs = {
        u1: [rec({ endpoint: 'fcm:' + 'a'.repeat(20), lang: 'en' }), rec({ endpoint: 'https://fcm.googleapis.com/fcm/send/x', p256dh: 'p', auth: 'a' })],
      };
      const lib = load('tickets_lib.js', {
        $os: env({ PUSH_URL: 'http://push', PUSH_SECRET: 's' }),
        $http: { send: (req) => (sent.push(...JSON.parse(req.body).notifications), { statusCode: 200 }) },
        $app: {
          findRecordsByFilter: (collection, filter, _s, _l, _o, params) => {
            if (collection === 'push_subscriptions') return subs[params.user] ?? [];
            return tickets.filter((t) => {
              if (deleted.includes(t)) return false;
              if (!t.getBool('paypal') || t.getBool('paid') || !t.getString('paypalUntil')) return false;
              if (filter.includes('{:soon}'))
                return !t.getBool('paypalReminded') && t.getString('paypalUntil') > params.now && t.getString('paypalUntil') <= params.soon;
              return t.getString('paypalUntil') <= params.now;
            });
          },
          findRecordById: (collection, id) => {
            if (collection === 'ticket_offers' && id === 'offer1') return rec({ title: 'Kneipentour' });
            throw new Error('not found');
          },
          saveNoValidate: (r) => saved.push(r.id),
          delete: (r) => deleted.push(r),
        },
      });
      return { lib, saved, deleted, sent };
    }

    it('reminds an hour before, once, and deletes what ran out', () => {
      const later = rec({ id: 'later', offer: 'offer1', user: 'u1', paypal: true, paypalUntil: at(61) });
      const soon = rec({ id: 'soon', offer: 'offer1', user: 'u1', paypal: true, paypalUntil: at(60) });
      const over = rec({ id: 'over', offer: 'offer1', user: 'u1', paypal: true, paypalUntil: at(0), paypalReminded: true });
      const missed = rec({ id: 'missed', offer: 'offer1', user: 'u1', paypal: true, paypalUntil: at(-10) });
      const paid = rec({ id: 'paid', offer: 'offer1', user: 'u1', paypal: true, paid: true, paypalUntil: at(-5) });
      const cash = rec({ id: 'cash', offer: 'offer1', user: 'u1', paypalUntil: at(-5) });
      const noLimit = rec({ id: 'nolimit', offer: 'offer1', user: 'u1', paypal: true });
      const { lib, saved, deleted, sent } = setup([later, soon, over, missed, paid, cash, noLimit]);

      const done = lib.expirePaypal(now);
      assert.deepEqual(JSON.parse(JSON.stringify(done)), { reminded: ['soon'], expired: ['over', 'missed'] });
      assert.deepEqual(saved, ['soon']);
      assert.equal(soon.getBool('paypalReminded'), true);
      assert.deepEqual(deleted.map((t) => t.id), ['over', 'missed']);
      assert.equal(sent.length, 2, 'one per device');
      assert.equal(sent[0].payload.title, 'Your PayPal reservation is running out');
      assert.match(sent[0].payload.body, /^Kneipentour: /);
      assert.equal(sent[0].payload.path, '/ersti/tickets');
      assert.equal(sent[0].keys, undefined, 'Firebase tokens need no keys');
      assert.equal(sent[1].payload.title, 'Deine PayPal-Reservierung läuft ab');
      assert.deepEqual(sent[1].keys, { p256dh: 'p', auth: 'a' });

      assert.deepEqual(JSON.parse(JSON.stringify(lib.expirePaypal(now))), { reminded: [], expired: [] }, 'nothing twice');
    });

    it('sets the time limit 4 hours ahead', () => {
      const { lib } = setup([]);
      assert.equal(lib.paypalUntil(now), at(240));
    });
  });

  describe('checkCapacity', () => {
    const offers = { full: 2, open: 3, unlimited: 0 };
    const sold = { full: 2, open: 2, unlimited: 50 };
    const capLib = load('tickets_lib.js', {
      $dbx: { hashExp: (exp) => exp },
      $app: {
        findRecordById: (collection, id) => {
          if (collection === 'ticket_offers' && id in offers) return rec({ capacity: offers[id] });
          throw new Error('not found');
        },
        countRecords: (collection, exp) => (collection === 'tickets' ? sold[exp.offer] : 0),
      },
    });
    const check = (offer, superuser = false) =>
      capLib.checkCapacity({ record: rec({ offer }, { isNew: true }), requestInfo: () => ({ auth: { isSuperuser: () => superuser } }) });

    it('refuses tickets for sold-out offers', () => {
      assert.throws(() => check('full'), /ausverkauft/);
    });

    it('accepts tickets while places are left, without a limit, and from superusers', () => {
      check('open');
      check('unlimited');
      check('missing');
      check('full', true);
    });
  });
});

describe('polls_lib', () => {
  const chats = {
    group1: rec({ kind: 'group', members: ['u1', 'u2'] }),
    open1: rec({ kind: 'open' }),
  };
  const polls = {
    p1: rec({ chat: 'group1', options: JSON.stringify(['A', 'B', 'C']), closed: false }),
    closed: rec({ chat: 'open1', options: '["A","B"]', closed: true }),
  };
  const lib = load('polls_lib.js', {
    $app: {
      findRecordById: (collection, id) => {
        const found = (collection === 'chats' ? chats : polls)[id];
        if (!found) throw new Error('not found');
        return found;
      },
    },
  });
  const vote = (poll, option, auth = { id: 'u1', isSuperuser: () => false }) =>
    lib.checkVote({ record: rec({ poll, option }), requestInfo: () => ({ auth }) });

  it('reads options safely', () => {
    assert.deepEqual([...lib.optionsOf(rec({ options: '["x","y"]' }))], ['x', 'y']);
    assert.deepEqual([...lib.optionsOf(rec({ options: 'not json' }))], []);
    assert.deepEqual([...lib.optionsOf(rec({ options: '{"a":1}' }))], []);
    assert.deepEqual([...lib.optionsOf(rec({}))], []);
  });

  it('checks chat membership for groups and direct chats only', () => {
    assert.equal(lib.requireChatAccess('group1', { id: 'u2' }), chats.group1);
    assert.throws(() => lib.requireChatAccess('group1', { id: 'u3' }), ForbiddenError);
    assert.equal(lib.requireChatAccess('open1', { id: 'u3' }), chats.open1);
    assert.throws(() => lib.requireChatAccess('nope', { id: 'u1' }), BadRequestError);
  });

  it('takes votes for existing answers of open polls in visible chats', () => {
    assert.doesNotThrow(() => vote('p1', 0));
    assert.doesNotThrow(() => vote('p1', 2));
    assert.throws(() => vote('p1', 3), /Diese Antwort gibt es nicht/);
    assert.throws(() => vote('p1', -1), /Diese Antwort gibt es nicht/);
    assert.throws(() => vote('closed', 0), /schon geschlossen/);
    assert.throws(() => vote('missing', 0), /Diese Umfrage gibt es nicht/);
    assert.throws(() => vote('p1', 0, { id: 'u3', isSuperuser: () => false }), ForbiddenError);
    assert.throws(() => vote('p1', 0, null), /Bitte melde dich an/);
    assert.doesNotThrow(() => vote('closed', 9, { id: 'su', isSuperuser: () => true }));
  });
});

describe('matrix_lib', () => {
  const MATRIX = { MATRIX_URL: 'http://synapse:8008/', MATRIX_SERVER_NAME: 'example.org', MATRIX_AS_TOKEN: 'as', MATRIX_HS_TOKEN: 'hs' };

  it('is off unless all four settings are there', () => {
    assert.equal(load('matrix_lib.js', { $os: env({ ...MATRIX, MATRIX_HS_TOKEN: '' }) }).config(), null);
    const cfg = load('matrix_lib.js', { $os: env(MATRIX) }).config();
    assert.equal(cfg.url, 'http://synapse:8008');
    assert.equal(cfg.bot, '@schildi:example.org');
    assert.equal(cfg.prefix, 'schildi_');
    const custom = load('matrix_lib.js', { $os: env({ ...MATRIX, MATRIX_BOT: 'bot', MATRIX_PREFIX: 'app_' }) }).config();
    assert.equal(custom.bot, '@bot:example.org');
    assert.equal(custom.prefix, 'app_');
  });

  it('names app users and recognises its own events', () => {
    const lib = load('matrix_lib.js', { $os: env(MATRIX) });
    const cfg = lib.config();
    assert.equal(lib.puppetOf(cfg, 'ABC123'), '@schildi_abc123:example.org');
    assert.equal(lib.isOurs(cfg, '@schildi:example.org'), true);
    assert.equal(lib.isOurs(cfg, '@schildi_abc:example.org'), true);
    assert.equal(lib.isOurs(cfg, '@anna:example.org'), false);
    assert.equal(lib.isOurs(cfg, '@discord_123:example.org'), false);
  });

  it('tells the bridged networks apart', () => {
    const lib = load('matrix_lib.js');
    assert.equal(lib.networkOf('@discord_1:x'), 'Discord');
    assert.equal(lib.networkOf('@Signal_1:x'), 'Signal');
    assert.equal(lib.networkOf('@telegram_1:x'), 'Telegram');
    assert.equal(lib.networkOf('@whatsapp_1:x'), 'WhatsApp');
    assert.equal(lib.networkOf('@anna:matrix.org'), 'Matrix');
  });

  it('turns message events into plain text', () => {
    const lib = load('matrix_lib.js');
    assert.equal(lib.textOf({ msgtype: 'm.text', body: ' Hallo ' }), 'Hallo');
    assert.equal(lib.textOf({ msgtype: 'm.notice', body: 'Bot' }), 'Bot');
    assert.equal(lib.textOf({ msgtype: 'm.emote', body: 'winkt' }), '* winkt');
    assert.equal(lib.textOf({ msgtype: 'm.image', body: 'foto.jpg' }), '[Bild] foto.jpg');
    assert.equal(lib.textOf({ msgtype: 'm.file', body: 'skript.pdf' }), '[Datei] skript.pdf');
    assert.equal(lib.textOf({ msgtype: 'm.location', body: 'Hier' }), '[Standort] Hier');
    assert.equal(lib.textOf({ msgtype: 'm.unknown', body: 'x' }), '');
    assert.equal(lib.textOf({ msgtype: 'm.text' }), '');
    assert.equal(lib.textOf(null), '');
    assert.equal(lib.textOf({ msgtype: 'm.text', body: 'z'.repeat(3000) }).length, 2000);
  });

  it('drops the quoted fallback of replies, and only of replies', () => {
    const lib = load('matrix_lib.js');
    const reply = { msgtype: 'm.text', body: '> <@anna:x> Wann?\n> Heute?\n\nUm 9', 'm.relates_to': { 'm.in_reply_to': { event_id: '$1' } } };
    assert.equal(lib.textOf(reply), 'Um 9');
    assert.equal(lib.textOf({ msgtype: 'm.text', body: '> Zitat\n\nText' }), '> Zitat\n\nText');
    // No blank line after the quote: not the usual fallback, so it stays
    assert.equal(lib.textOf({ ...reply, body: '> quote\nText' }), '> quote\nText');
  });

  it('pauses the bridge for a minute after Synapse could not be reached', () => {
    const store = new Map();
    let calls = 0;
    let reachable = false;
    const lib = load('matrix_lib.js', {
      $os: env(MATRIX),
      $app: { store: () => ({ get: (k) => store.get(k), set: (k, v) => store.set(k, v), remove: (k) => store.delete(k) }) },
      $http: {
        send: () => {
          calls++;
          if (!reachable) throw new Error('timeout');
          return { statusCode: 200, json: { event_id: '$e' } };
        },
      },
    });
    const cfg = lib.config();
    assert.equal(lib.sendAs(cfg, 'u1', 'Anna', '!r:x', 'm.room.message', 't1', { body: 'x' }), '');
    assert.equal(calls, 1, 'stops at the first failed request');
    reachable = true;
    assert.equal(lib.sendAs(cfg, 'u1', 'Anna', '!r:x', 'm.room.message', 't2', { body: 'x' }), '');
    assert.equal(calls, 1, 'no requests during the pause');
    store.set('matrix:down', Date.now() - 61 * 1000);
    assert.equal(lib.sendAs(cfg, 'u1', 'Anna', '!r:x', 'm.room.message', 't3', { body: 'x' }), '$e');
  });

  it('never links direct chats to a room', () => {
    const lib = load('matrix_lib.js');
    assert.equal(lib.roomOf(rec({ kind: 'group', matrixRoom: '!r:x' })), '!r:x');
    assert.equal(lib.roomOf(rec({ kind: 'direct', matrixRoom: '!r:x' })), '');
    assert.equal(lib.roomOf(null), '');
  });
});
