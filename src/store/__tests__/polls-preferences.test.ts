import type PocketBase from 'pocketbase';

import { loadAll, toPerson, toPoll, toPollVote, toPreferences } from '@/backend/remote';
import type { AuthUser, ChatMessage, Poll, Preferences } from '@/data/types';
import {
  canCreatePoll,
  chatTimeline,
  needsPreferences,
  preferenceTotals,
  reducer,
  paidAmount,
  ticketStats,
} from '@/store/ophase-store';
import { runRemote } from '@/store/remote-actions';
import { makeState } from '@/test/fixtures';

const rec = (fields: Record<string, unknown>) => ({ collectionId: 'c', collectionName: 'x', ...fields }) as never;
const ersti: AuthUser = { id: 'e1', name: 'Kim', email: 'k@x.de', role: 'ersti' };
const tutor: AuthUser = { id: 't1', name: 'Alex', email: 'a@x.de', role: 'tutor' };
const admin: AuthUser = { ...tutor, id: 'a1', role: 'admin' };

function fakePb() {
  const api = {
    create: jest.fn(async (data: Record<string, unknown>) => ({ id: 'new', collectionId: 'c', collectionName: 'x', ...data })),
    update: jest.fn(async (id: string, data: Record<string, unknown>) => ({ id, collectionId: 'c', collectionName: 'x', ...data })),
    delete: jest.fn(async () => true),
  };
  const collection = jest.fn(() => api);
  const pb = { collection, authStore: { record: { name: 'Alex' } } } as unknown as PocketBase;
  return { pb, api, collection };
}

const poll = (id: string, chatId: string, createdAt: number, extra: Partial<Poll> = {}): Poll => ({
  id,
  chatId,
  question: 'Pizza?',
  options: ['ja', 'nein'],
  counts: [0, 0],
  voters: 0,
  closed: false,
  createdAt,
  ...extra,
});
const prefs = (userId: string, extra: Partial<Preferences> = {}): Preferences => ({
  id: `p-${userId}`,
  userId,
  alcohol: 'unknown',
  diet: 'unknown',
  note: '',
  updatedAt: 0,
  ...extra,
});

describe('mappers', () => {
  it('toPoll keeps one count per option and fills missing ones', () => {
    expect(toPoll(rec({ id: 'p1', chat: 'c1', question: 'Wann?', options: ['Mo', 'Di', 'Mi'], counts: [2], voters: 2, created: '2026-10-12 10:00:00.000Z' }))).toEqual({
      id: 'p1',
      chatId: 'c1',
      question: 'Wann?',
      options: ['Mo', 'Di', 'Mi'],
      counts: [2, 0, 0],
      voters: 2,
      closed: false,
      createdBy: undefined,
      createdAt: Date.parse('2026-10-12T10:00:00.000Z'),
    });
  });

  it('toPollVote and toPreferences map field names and unknown values', () => {
    expect(toPollVote(rec({ id: 'v1', poll: 'p1', option: 1 }))).toEqual({ id: 'v1', pollId: 'p1', option: 1 });
    expect(toPreferences(rec({ id: 'x', user: 'e1', alcohol: 'no', diet: 'pescetarian', note: undefined }))).toEqual({
      id: 'x',
      userId: 'e1',
      alcohol: 'no',
      diet: 'unknown',
      note: '',
      updatedAt: 0,
    });
  });

  it('toPerson keeps the role and sign-up time', () => {
    expect(toPerson(rec({ id: 'u1', email: 'a@b.de', role: 'admin', created: '2026-10-01 08:00:00.000Z' }))).toEqual({
      id: 'u1',
      name: 'a@b.de',
      role: 'admin',
      createdAt: Date.parse('2026-10-01T08:00:00.000Z'),
    });
  });
});

describe('loadAll', () => {
  it('marks preferences as loaded, even when there are none yet', async () => {
    const getFullList = jest.fn(async () => []);
    const getList = jest.fn(async () => ({ items: [] }));
    const pb = { collection: jest.fn(() => ({ getFullList, getList })) } as unknown as PocketBase;
    const out = await loadAll(pb, ersti);
    expect(out.preferences).toEqual([]);
    expect(out.preferencesLoaded).toBe(true);
    expect(out.polls).toEqual([]);
    expect(out.pollVotes).toEqual([]);
  });
});

describe('runRemote: polls', () => {
  it('creates a poll with trimmed, non-empty options', async () => {
    const { pb, api, collection } = fakePb();
    await runRemote(pb, { type: 'createPoll', chatId: 'c-all', question: ' Pizza? ', options: [' ja ', '', 'nein'] }, makeState(), tutor);
    expect(collection).toHaveBeenCalledWith('polls');
    expect(api.create).toHaveBeenCalledWith({ chat: 'c-all', question: 'Pizza?', options: ['ja', 'nein'], createdBy: 't1' });
  });

  it('votes once, then changes the existing vote', async () => {
    const { pb, api } = fakePb();
    await runRemote(pb, { type: 'vote', pollId: 'p1', option: 0 }, makeState(), ersti);
    expect(api.create).toHaveBeenCalledWith({ poll: 'p1', user: 'e1', option: 0 });

    const state = makeState({ pollVotes: [{ id: 'v1', pollId: 'p1', option: 0 }] });
    await runRemote(pb, { type: 'vote', pollId: 'p1', option: 1 }, state, ersti);
    expect(api.update).toHaveBeenCalledWith('v1', { option: 1 });

    // Same option again: nothing to send
    api.update.mockClear();
    expect(await runRemote(pb, { type: 'vote', pollId: 'p1', option: 0 }, state, ersti)).toEqual([]);
    expect(api.update).not.toHaveBeenCalled();
  });

  it('retracts the own vote and closes polls with only the closed flag', async () => {
    const { pb, api, collection } = fakePb();
    const state = makeState({ pollVotes: [{ id: 'v1', pollId: 'p1', option: 0 }] });
    await runRemote(pb, { type: 'retractVote', pollId: 'p1' }, state, ersti);
    expect(collection).toHaveBeenLastCalledWith('poll_votes');
    expect(api.delete).toHaveBeenCalledWith('v1');
    await runRemote(pb, { type: 'closePoll', pollId: 'p1' }, state, tutor);
    expect(api.update).toHaveBeenCalledWith('p1', { closed: true });
  });
});

describe('runRemote: preferences and accounts', () => {
  it('creates preferences the first time, then updates them', async () => {
    const { pb, api } = fakePb();
    await runRemote(pb, { type: 'savePreferences', alcohol: 'no', diet: 'vegan', note: ' komme Di ' }, makeState(), ersti);
    expect(api.create).toHaveBeenCalledWith({ alcohol: 'no', diet: 'vegan', note: 'komme Di', user: 'e1' });

    const state = makeState({ preferences: [prefs('e1')] });
    await runRemote(pb, { type: 'savePreferences', alcohol: 'yes', diet: 'all', note: '' }, state, ersti);
    expect(api.update).toHaveBeenCalledWith('p-e1', { alcohol: 'yes', diet: 'all', note: '' });
  });

  it('deleting an account removes the person and their answers', async () => {
    const { pb, api, collection } = fakePb();
    const state = makeState({ erstis: [{ id: 'e1', name: 'Kim' }], preferences: [prefs('e1'), prefs('e2')] });
    const events = await runRemote(pb, { type: 'deleteUser', userId: 'e1' }, state, admin);
    expect(collection).toHaveBeenCalledWith('users');
    expect(api.delete).toHaveBeenCalledWith('e1');
    const next = events.reduce((s, event) => reducer(s, { type: 'remoteEvent', event }), state);
    expect(next.erstis).toEqual([]);
    expect(next.preferences.map((p) => p.userId)).toEqual(['e2']);
  });
});

describe('reducer: polls', () => {
  it('replaces totals on realtime updates', () => {
    const state = makeState({ polls: [poll('p1', 'c-all', 1)] });
    const next = reducer(state, {
      type: 'remoteEvent',
      event: { collection: 'polls', action: 'update', record: rec({ id: 'p1', chat: 'c-all', options: ['ja', 'nein'], counts: [3, 1], voters: 4 }) },
    });
    expect(next.polls[0].counts).toEqual([3, 1]);
    expect(next.polls[0].voters).toBe(4);
  });

  it('a deleted poll takes the own vote with it; a deleted chat its polls', () => {
    let state = makeState({
      polls: [poll('p1', 'c-all', 1), poll('p2', 'g1', 2)],
      pollVotes: [
        { id: 'v1', pollId: 'p1', option: 0 },
        { id: 'v2', pollId: 'p2', option: 1 },
      ],
    });
    state = reducer(state, { type: 'remoteEvent', event: { collection: 'polls', action: 'delete', record: rec({ id: 'p1' }) } });
    expect(state.pollVotes.map((v) => v.id)).toEqual(['v2']);
    state = reducer(state, { type: 'remoteEvent', event: { collection: 'chats', action: 'delete', record: rec({ id: 'g1' }) } });
    expect(state.polls).toEqual([]);
    expect(state.pollVotes).toEqual([]);
  });
});

describe('helpers', () => {
  it('chatTimeline merges messages and polls of one chat by time', () => {
    const msg = (id: string, chatId: string, createdAt: number): ChatMessage => ({
      id,
      chatId,
      text: id,
      authorId: 'u1',
      authorName: 'A',
      authorIsTutor: false,
      createdAt,
    });
    const items = chatTimeline([msg('m1', 'c-all', 1), msg('m2', 'c-all', 3), msg('x', 'g1', 2)], [poll('p1', 'c-all', 2), poll('p2', 'g1', 0)], 'c-all');
    expect(items.map((i) => `${i.kind}:${i.item.id}`)).toEqual(['message:m1', 'poll:p1', 'message:m2']);
  });

  it('canCreatePoll: tutors and admins where they may write', () => {
    const state = makeState();
    const [info, alle, group] = state.chats; // c-info, c-all, g1 with members u1, u2
    expect(canCreatePoll(alle, ersti)).toBe(false);
    expect(canCreatePoll(alle, tutor)).toBe(true);
    expect(canCreatePoll(info, admin)).toBe(true);
    expect(canCreatePoll(group, tutor)).toBe(false);
    expect(canCreatePoll(group, { ...tutor, id: 'u1' })).toBe(true);
    expect(canCreatePoll(alle, undefined)).toBe(false);
  });

  it('needsPreferences only for logged-in Erstis without answers, once loaded', () => {
    expect(needsPreferences(makeState({ preferencesLoaded: false }), ersti)).toBe(false);
    expect(needsPreferences(makeState({ preferencesLoaded: true }), ersti)).toBe(true);
    expect(needsPreferences(makeState({ preferencesLoaded: true, preferences: [prefs('e1')] }), ersti)).toBe(false);
    expect(needsPreferences(makeState({ preferencesLoaded: true }), tutor)).toBe(false);
    expect(needsPreferences(makeState({ preferencesLoaded: true }), undefined)).toBe(false);
  });

  it('preferenceTotals counts each answer', () => {
    const totals = preferenceTotals([
      prefs('a', { alcohol: 'no', diet: 'vegan' }),
      prefs('b', { alcohol: 'no', diet: 'all' }),
      prefs('c', { alcohol: 'yes' }),
    ]);
    expect(totals.answered).toBe(3);
    expect(totals.alcohol).toEqual({ yes: 1, no: 2, unknown: 0 });
    expect(totals.diet).toEqual({ all: 1, vegetarian: 0, vegan: 1, unknown: 1 });
    expect(totals.withNote).toBe(0);
    expect(preferenceTotals([prefs('a', { note: 'ab Di' }), prefs('b', { note: '  ' })]).withNote).toBe(1);
  });

  it('ticketStats counts per offer, overall and cash per tutor', () => {
    const offers = [
      { id: 'o1', title: 'Bouldern', priceCents: 1200, capacity: 10, createdAt: 0 },
      { id: 'o2', title: 'Kneipe', priceCents: 500, createdAt: 0 },
    ];
    const ticket = (id: string, offerId: string, paid: boolean, collectedBy?: string, checkedIn = false) => ({
      id,
      offerId,
      holderName: id,
      code: id,
      paid,
      collectedBy,
      checkedIn,
      createdAt: 0,
    });
    const stats = ticketStats(offers, [
      ticket('a', 'o1', true, 't1', true),
      ticket('b', 'o1', true, 't2'),
      ticket('c', 'o1', false),
      ticket('d', 'o2', true, 't1'),
      ticket('e', 'o2', true),
      ticket('x', 'gone', true, 't1'), // offer deleted meanwhile: ignored
    ]);
    expect(stats.perOffer.map(({ offer, ...rest }) => ({ id: offer.id, ...rest }))).toEqual([
      { id: 'o1', sold: 3, paid: 2, open: 1, checkedIn: 1, collectedCents: 2400, cardCents: 0, paypalCents: 0, openCents: 1200 },
      { id: 'o2', sold: 2, paid: 2, open: 0, checkedIn: 0, collectedCents: 1000, cardCents: 0, paypalCents: 0, openCents: 0 },
    ]);
    expect(stats.totals).toEqual({
      sold: 5,
      paid: 4,
      open: 1,
      checkedIn: 1,
      collectedCents: 3400,
      cardCents: 0,
      paypalCents: 0,
      openCents: 1200,
    });
    expect(stats.cashByCollector).toEqual([
      { collectorId: 't1', count: 2, cents: 1700 },
      { collectorId: 't2', count: 1, cents: 1200 },
      { collectorId: '', count: 1, cents: 500 },
    ]);
  });

  it('ticketStats counts card payments as collected, but not as cash with a tutor', () => {
    const offers = [{ id: 'o1', title: 'Pizza', priceCents: 500, createdAt: 0 }];
    const ticket = (id: string, paid: boolean, method?: 'cash' | 'card') => ({
      id,
      offerId: 'o1',
      holderName: id,
      code: id,
      paid,
      method,
      collectedBy: paid ? 't1' : undefined,
      checkedIn: false,
      createdAt: 0,
    });
    const stats = ticketStats(offers, [ticket('a', true, 'cash'), ticket('b', true, 'card'), ticket('c', true, 'card'), ticket('d', false)]);
    expect(stats.perOffer[0]).toMatchObject({ paid: 3, collectedCents: 1500, cardCents: 1000, openCents: 500 });
    expect(stats.totals.cardCents).toBe(1000);
    expect(stats.cashByCollector).toEqual([{ collectorId: 't1', count: 1, cents: 500 }]);
  });

  it('ticketStats counts PayPal payments as collected, but not as cash with the admin who confirmed them', () => {
    const offers = [{ id: 'o1', title: 'Pizza', priceCents: 500, createdAt: 0 }];
    const base = { offerId: 'o1', holderName: 'x', code: 'C', collectedBy: 't1', checkedIn: false, createdAt: 0 };
    const stats = ticketStats(offers, [
      { ...base, id: 'a', paid: true, method: 'cash' as const },
      { ...base, id: 'b', paid: true, method: 'paypal' as const, paypal: true },
      { ...base, id: 'c', paid: false, paypal: true, collectedBy: undefined },
    ]);
    expect(stats.perOffer[0]).toMatchObject({ paid: 2, collectedCents: 1000, paypalCents: 500, openCents: 500 });
    expect(stats.totals.paypalCents).toBe(500);
    expect(stats.cashByCollector).toEqual([{ collectorId: 't1', count: 1, cents: 500 }]);
  });

  it('ticketStats uses the amounts recorded at payment time and keeps deleted collectors by name', () => {
    // Price went up from 5 € to 8 € after two tickets were paid
    const offers = [{ id: 'o1', title: 'Pizza', priceCents: 800, createdAt: 0 }];
    const base = { offerId: 'o1', code: 'C', checkedIn: false, createdAt: 0 };
    const stats = ticketStats(offers, [
      { ...base, id: 'a', holderName: 'A', paid: true, method: 'cash', paidCents: 500, collectedBy: 't1', collectorName: 'Alex' },
      // The collecting tutor's account was deleted: only the recorded name is left
      { ...base, id: 'b', holderName: 'Gelöschtes Konto', paid: true, method: 'cash', paidCents: 500, collectorName: 'Kim' },
      { ...base, id: 'c', holderName: 'C', paid: true, method: 'card', paidCents: 800, collectedBy: 't1' },
      { ...base, id: 'd', holderName: 'D', paid: false },
    ]);
    expect(stats.perOffer[0]).toMatchObject({ collectedCents: 1800, cardCents: 800, openCents: 800 });
    expect(stats.cashByCollector).toEqual([
      { collectorId: 't1', collectorName: 'Alex', count: 1, cents: 500 },
      { collectorId: '', collectorName: 'Kim', count: 1, cents: 500 },
    ]);
  });

  it('paidAmount: recorded amount, current price only as a fallback', () => {
    const offer = { id: 'o1', title: 'Pizza', priceCents: 800, createdAt: 0 };
    const t = { id: 'x', offerId: 'o1', holderName: 'X', code: 'C', checkedIn: false, createdAt: 0 };
    expect(paidAmount({ ...t, paid: true, paidCents: 500 }, offer)).toBe(500);
    expect(paidAmount({ ...t, paid: true, paidCents: 0 }, offer)).toBe(0);
    expect(paidAmount({ ...t, paid: true }, offer)).toBe(800);
    expect(paidAmount({ ...t, paid: false, paidCents: 500 }, offer)).toBe(0);
  });
});
