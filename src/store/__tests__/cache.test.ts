import AsyncStorage from '@react-native-async-storage/async-storage';

import { MESSAGE_PAGE } from '@/backend/remote';
import type { AuthUser, ChatMessage } from '@/data/types';
import { accountSnapshot, clearAccountSnapshot, loadSnapshot, publicSnapshot, saveSnapshot } from '@/store/cache';
import { makeState } from '@/test/fixtures';

const ersti: AuthUser = { id: 'u1', name: 'Kim', email: 'k@x.de', role: 'ersti' };
const tutor: AuthUser = { id: 't1', name: 'Alex', email: 'a@x.de', role: 'tutor' };
const msg = (id: string, chatId: string, createdAt: number): ChatMessage => ({
  id,
  chatId,
  text: id,
  authorId: 'u2',
  authorName: 'B',
  authorIsTutor: false,
  createdAt,
});
const ticket = (id: string, userId?: string) => ({
  id,
  offerId: 'o1',
  userId,
  holderName: id,
  code: id,
  paid: false,
  checkedIn: false,
  createdAt: 0,
});

beforeEach(() => AsyncStorage.clear());

describe('what goes into the cache', () => {
  const state = makeState({
    tickets: [ticket('mine', 'u1'), ticket('other', 'u5'), ticket('cash')],
    erstis: [
      { id: 'u2', name: 'In my group', createdAt: 5 },
      { id: 'u5', name: 'Stranger' },
    ],
    preferences: [{ id: 'p', userId: 'u1', alcohol: 'no', diet: 'vegan', note: 'x', updatedAt: 0 }],
  });

  it('public part: plan, news and offers only', () => {
    expect(Object.keys(publicSnapshot(state)).sort()).toEqual(['announcements', 'events', 'ticketOffers']);
  });

  it('Erstis keep their own tickets, no tasks, and only names from their chats', () => {
    const snap = accountSnapshot(state, ersti);
    expect(snap.tickets.map((t) => t.id)).toEqual(['mine']);
    expect(snap.tasks).toEqual([]);
    expect(snap.erstis).toEqual([{ id: 'u2', name: 'In my group' }]); // g1 has members u1, u2
    // Never cached: the answers for the planning
    expect(snap).not.toHaveProperty('preferences');
  });

  it("tutors keep tasks but nobody's tickets", () => {
    const snap = accountSnapshot(state, tutor);
    expect(snap.tickets).toEqual([]);
    expect(snap.tasks.map((t) => t.id)).toEqual(['k1', 'k2']);
  });

  it('keeps the newest page per chat and remembers that more exist', () => {
    const many = Array.from({ length: MESSAGE_PAGE + 3 }, (_, i) => msg(`m${i}`, 'c-all', i));
    const snap = accountSnapshot(makeState({ messages: [...many, msg('g', 'g1', 1)], messageHasMore: { 'c-all': false, g1: false } }), ersti);
    const inAll = snap.messages.filter((m) => m.chatId === 'c-all');
    expect(inAll).toHaveLength(MESSAGE_PAGE);
    expect(inAll[0].id).toBe('m3');
    expect(snap.messageHasMore).toEqual({ 'c-all': true, g1: false });
  });
});

describe('saving and loading', () => {
  it('round-trips per account and drops the account part on logout', async () => {
    const state = makeState({ messages: [msg('m1', 'c-all', 1)], tickets: [ticket('mine', 'u1')] });
    await saveSnapshot(state, ersti);

    const loaded = await loadSnapshot(ersti);
    expect(loaded?.data.events).toEqual(state.events);
    expect(loaded?.data.messages?.map((m) => m.id)).toEqual(['m1']);
    expect(loaded?.data).not.toHaveProperty('role');

    // Someone else on this device, or nobody logged in: only the public part
    expect((await loadSnapshot(tutor))?.data.messages).toBeUndefined();
    expect((await loadSnapshot(undefined))?.data.events).toEqual(state.events);

    await clearAccountSnapshot('u1');
    const after = await loadSnapshot(ersti);
    expect(after?.data.messages).toBeUndefined();
    expect(after?.data.events).toEqual(state.events);
  });

  it('ignores the account part after a role change', async () => {
    await saveSnapshot(makeState({ messages: [msg('m1', 'c-all', 1)] }), ersti);
    expect((await loadSnapshot({ ...ersti, role: 'tutor' }))?.data.messages).toBeUndefined();
  });

  it('ignores broken entries', async () => {
    await AsyncStorage.setItem('schildi-app/cache/v1/public', '{not json');
    expect(await loadSnapshot(undefined)).toBeUndefined();
  });
});
