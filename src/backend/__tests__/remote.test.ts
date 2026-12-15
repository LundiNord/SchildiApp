import type PocketBase from 'pocketbase';

import {
  loadAll,
  loadMessagePage,
  MESSAGE_PAGE,
  newTicketCode,
  parseUserQr,
  readableCollections,
  subscribeAll,
  toAnnouncement,
  toAuthUser,
  toEvent,
  toChat,
  toMessage,
  toOffer,
  toTask,
  toTicket,
  userQrValue,
} from '@/backend/remote';
import type { AuthUser } from '@/data/types';

const rec = (fields: Record<string, unknown>) => ({ collectionId: 'c', collectionName: 'x', ...fields }) as never;
const tutor: AuthUser = { id: 'u1', name: 'Alex', email: 'a@x.de', role: 'tutor' };
const ersti: AuthUser = { id: 'u2', name: 'Kim', email: 'k@x.de', role: 'ersti' };

describe('record mappers', () => {
  it('toEvent turns empty strings into undefined and defaults lists', () => {
    expect(toEvent(rec({ id: 'e1', title: 'Bouldern', day: 3, start: '10:00', end: '', location: '', leads: undefined }))).toEqual({
      id: 'e1',
      day: 3,
      start: '10:00',
      end: undefined,
      title: 'Bouldern',
      location: undefined,
      mapUrl: undefined,
      notes: undefined,
      leadIds: [],
      sort: 0,
    });
  });

  it('toTask parses PocketBase dates (space separated)', () => {
    const task = toTask(rec({ id: 'k1', title: 'T', event: '', assignees: ['u1'], done: 1, created: '2026-10-05 08:30:00.000Z' }));
    expect(task).toEqual({
      id: 'k1',
      title: 'T',
      eventId: undefined,
      assigneeIds: ['u1'],
      done: true,
      createdAt: Date.parse('2026-10-05T08:30:00.000Z'),
    });
  });

  it('unparseable or missing dates become 0', () => {
    expect(toAnnouncement(rec({ id: 'a', text: 'x', created: 'nope' })).createdAt).toBe(0);
    expect(toAnnouncement(rec({ id: 'a', text: 'x' })).createdAt).toBe(0);
  });

  it('toOffer: capacity 0 means unlimited', () => {
    expect(toOffer(rec({ id: 'o', title: 'X', capacity: 0 })).capacity).toBeUndefined();
    expect(toOffer(rec({ id: 'o', title: 'X', capacity: 20, priceCents: 500 }))).toMatchObject({ capacity: 20, priceCents: 500 });
    expect(toOffer(rec({ id: 'o', title: 'X' })).priceCents).toBe(0);
  });

  it('toTicket: empty paidAt becomes undefined', () => {
    const t = toTicket(rec({ id: 'x', offer: 'o', holderName: 'Kim', code: 'C', paid: false, paidAt: '', user: '', collectedBy: '' }));
    expect(t).toMatchObject({ offerId: 'o', paidAt: undefined, userId: undefined, collectedBy: undefined, checkedIn: false });
  });

  it('toTicket: payment method, with old paid tickets counting as cash', () => {
    const base = { id: 'x', offer: 'o', holderName: 'Kim', code: 'C' };
    expect(toTicket(rec({ ...base, paid: true, method: 'card' })).method).toBe('card');
    expect(toTicket(rec({ ...base, paid: true, method: '' })).method).toBe('cash');
    expect(toTicket(rec({ ...base, paid: false, method: '' })).method).toBeUndefined();
    expect(toTicket(rec({ ...base, paid: true, method: 'paypal', paypal: true }))).toMatchObject({ method: 'paypal', paypal: true });
    expect(toTicket(rec({ ...base, paid: false, paypal: true }))).toMatchObject({ method: undefined, paypal: true });
    expect(toTicket(rec({ ...base, paid: false, paypal: false })).paypal).toBeUndefined();
    expect(toTicket(rec({ ...base, paid: false, paypal: true, paypalUntil: '2026-10-12 14:00:00.000Z' })).paypalUntil).toBe(
      Date.parse('2026-10-12T14:00:00.000Z'),
    );
    expect(toTicket(rec({ ...base, paid: true, paypal: true, paypalUntil: '2026-10-12 14:00:00.000Z' })).paypalUntil).toBeUndefined();
  });

  it('toTicket: recorded amount and collector name only on paid tickets', () => {
    const base = { id: 'x', offer: 'o', holderName: 'Kim', code: 'C' };
    expect(toTicket(rec({ ...base, paid: true, paidCents: 500, collectorName: 'Alex' }))).toMatchObject({
      paidCents: 500,
      collectorName: 'Alex',
    });
    expect(toTicket(rec({ ...base, paid: false, paidCents: 0, collectorName: '' }))).toMatchObject({
      paidCents: undefined,
      collectorName: undefined,
    });
  });

  it('toMessage uses ? for a missing author name and keeps the chat', () => {
    const m = toMessage(rec({ id: 'm', chat: 'c1', text: 'hi', author: 'u1', authorName: '' }));
    expect(m.authorName).toBe('?');
    expect(m.chatId).toBe('c1');
  });

  it('toChat defaults name and members', () => {
    expect(toChat(rec({ id: 'c', kind: 'open', created: '' }))).toEqual({
      id: 'c',
      kind: 'open',
      name: '',
      memberIds: [],
      createdBy: undefined,
      createdAt: 0,
    });
    expect(toChat(rec({ id: 'd', kind: 'direct', name: '', members: ['u1', 'u2'], createdBy: 'u1' }))).toMatchObject({
      memberIds: ['u1', 'u2'],
      createdBy: 'u1',
    });
  });

  it('toAuthUser: unknown roles become ersti, name falls back to email', () => {
    expect(toAuthUser(rec({ id: 'u', email: 'e@x.de', role: 'hacker' }))).toEqual({ id: 'u', name: 'e@x.de', email: 'e@x.de', role: 'ersti' });
    expect(toAuthUser(rec({ id: 'u', name: 'T', email: 'e', role: 'tutor' })).role).toBe('tutor');
    expect(toAuthUser(rec({ id: 'u', name: 'A', email: 'e', role: 'admin' })).role).toBe('admin');
  });
});

describe('readableCollections', () => {
  it('depends on login and role', () => {
    // Polls without an account: only the ones under news posts (server rules)
    expect(readableCollections()).toEqual(['events', 'announcements', 'ticket_offers', 'polls']);
    expect(readableCollections(ersti)).toEqual([
      'events',
      'announcements',
      'ticket_offers',
      'polls',
      'tickets',
      'chats',
      'messages',
      'poll_votes',
      'reactions',
      'users',
      'preferences',
    ]);
    expect(readableCollections(tutor)).toEqual(expect.arrayContaining(['tasks', 'users', 'polls', 'poll_votes']));
    expect(readableCollections(ersti)).not.toContain('tasks');
    // Only the Ersti (own answers) and admins (everyone's) read preferences
    expect(readableCollections(tutor)).not.toContain('preferences');
    expect(readableCollections({ ...tutor, role: 'admin' })).toEqual(expect.arrayContaining(['tasks', 'preferences']));
  });
});

describe('newTicketCode', () => {
  it('is 10 characters without ambiguous ones', () => {
    for (let i = 0; i < 200; i++) {
      const code = newTicketCode();
      expect(code).toHaveLength(10);
      expect(code).not.toMatch(/[01ILO]/);
      expect(code).toMatch(/^[A-Z2-9]+$/);
    }
  });
});

function fakePb(data: Record<string, Record<string, unknown>[]>) {
  const calls: { name: string; method: string; args: unknown[] }[] = [];
  const collection = jest.fn((name: string) => ({
    getFullList: jest.fn(async (opts: unknown) => {
      calls.push({ name, method: 'getFullList', args: [opts] });
      return (data[name] ?? []).map(rec);
    }),
    // Filters come from pb.filter below as "chat=<id>"; pages hold `perPage` items, newest first
    getList: jest.fn(async (page: number, perPage: number, opts: { filter?: string }) => {
      calls.push({ name, method: 'getList', args: [page, perPage, opts] });
      const chat = opts?.filter?.match(/chat=(\w+)/)?.[1];
      const all = (data[name] ?? []).filter((r) => !chat || r.chat === chat);
      return { items: all.slice(0, perPage).map(rec), totalItems: all.length };
    }),
    subscribe: jest.fn(async (_topic: string, cb: (e: unknown) => void) => {
      calls.push({ name, method: 'subscribe', args: [cb] });
      if (name === 'tickets') throw new Error('forbidden');
      return jest.fn();
    }),
  }));
  const filter = (_expr: string, params: Record<string, unknown>) => `chat=${params.chat}`;
  return { pb: { collection, filter } as unknown as PocketBase, calls };
}

describe('loadAll', () => {
  it('loads only public collections when logged out', async () => {
    const { pb, calls } = fakePb({ events: [{ id: 'e1', title: 'A' }] });
    const out = await loadAll(pb);
    expect(Object.keys(out).sort()).toEqual(['announcements', 'events', 'polls', 'ticketOffers']);
    expect(out.events?.[0]).toMatchObject({ id: 'e1', title: 'A' });
    expect(calls.find((c) => c.name === 'events')?.args[0]).toEqual({ sort: 'sort,created' });
  });

  it('splits users into tutors and erstis and loads the newest message page of every chat', async () => {
    const { pb, calls } = fakePb({
      users: [
        { id: 'u1', name: 'Alex', role: 'tutor' },
        { id: 'u2', email: 'k@x.de', role: 'ersti' },
        { id: 'u3', name: 'Ada', role: 'admin' },
      ],
      chats: [
        { id: 'c1', kind: 'open' },
        { id: 'c2', kind: 'group', members: ['u1'] },
      ],
      // Newest first, like the server sends them
      messages: [
        { id: 'm3', chat: 'c2', text: 'quiet group', author: 'u1', created: '2026-10-12 10:03:00.000Z' },
        { id: 'm2', chat: 'c1', text: 'second', author: 'u1', created: '2026-10-12 10:02:00.000Z' },
        { id: 'm1', chat: 'c1', text: 'first', author: 'u2', created: '2026-10-12 10:01:00.000Z' },
      ],
    });
    const out = await loadAll(pb, tutor);
    expect(out.tutors).toEqual([
      { id: 'u1', name: 'Alex', role: 'tutor' },
      { id: 'u3', name: 'Ada', role: 'admin' },
    ]);
    expect(out.erstis).toEqual([{ id: 'u2', name: 'k@x.de' }]);
    // One page per chat, merged in time order
    expect(out.messages?.map((m) => m.id)).toEqual(['m1', 'm2', 'm3']);
    expect(calls.filter((c) => c.method === 'getList').map((c) => c.args)).toEqual([
      [1, MESSAGE_PAGE, { filter: 'chat=c1', sort: '-created' }],
      [1, MESSAGE_PAGE, { filter: 'chat=c2', sort: '-created' }],
    ]);
    expect(out.messageHasMore).toEqual({ c1: false, c2: false });
    expect(out.messagesLoaded).toBe(true);
    expect(out.tasks).toEqual([]);
  });
});

describe('subscribeAll', () => {
  it('forwards realtime events and survives a failed subscription', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const { pb, calls } = fakePb({});
    const onEvent = jest.fn();
    const unsubscribe = await subscribeAll(pb, ersti, onEvent);

    const subs = calls.filter((c) => c.method === 'subscribe');
    expect(subs.map((c) => c.name)).toEqual(readableCollections(ersti));
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('tickets'), expect.any(Error));

    const eventsCb = subs.find((c) => c.name === 'events')!.args[0] as (e: unknown) => void;
    eventsCb({ action: 'update', record: { id: 'e1' } });
    expect(onEvent).toHaveBeenCalledWith({ collection: 'events', action: 'update', record: { id: 'e1' } });

    expect(() => unsubscribe()).not.toThrow();
    warn.mockRestore();
  });
});

describe('personal QR codes', () => {
  it('round-trips id and secret code', () => {
    const value = userQrValue({ id: 'abc123', qrCode: 'S3CRET' });
    expect(value).toBe('schildi:user:abc123:S3CRET');
    expect(parseUserQr(value)).toEqual({ userId: 'abc123', qrCode: 'S3CRET' });
  });

  it('still reads the older codes without a secret', () => {
    expect(parseUserQr('schildi:user:abc123')).toEqual({ userId: 'abc123', qrCode: undefined });
    expect(userQrValue({ id: 'abc123' })).toBe('schildi:user:abc123');
  });

  it('ignores other QR codes', () => {
    expect(parseUserQr('https://example.org')).toBeUndefined();
    expect(parseUserQr('schildi:user:')).toBeUndefined();
  });

  it('reads the secret code into the logged-in account', () => {
    expect(toAuthUser(rec({ id: 'u', email: 'e', role: 'ersti', qrCode: 'Q' })).qrCode).toBe('Q');
    expect(toAuthUser(rec({ id: 'u', email: 'e', role: 'ersti', qrCode: '' })).qrCode).toBeUndefined();
  });
});

describe('loadMessagePage', () => {
  it('reports older messages and returns the page oldest first', async () => {
    const messages = Array.from({ length: MESSAGE_PAGE + 5 }, (_, i) => ({
      id: `m${i}`,
      chat: 'c1',
      text: '',
      author: 'u1',
      created: `2026-10-12 10:00:${String(59 - (i % 60)).padStart(2, '0')}.000Z`,
    }));
    const { pb } = fakePb({ messages });
    const page = await loadMessagePage(pb, 'c1');
    expect(page.messages).toHaveLength(MESSAGE_PAGE);
    expect(page.messages[0].id).toBe(`m${MESSAGE_PAGE - 1}`);
    expect(page.hasMore).toBe(true);
  });
});
