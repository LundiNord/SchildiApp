import type PocketBase from 'pocketbase';

import { readableCollections, toReaction } from '@/backend/remote';
import type { AuthUser, Reaction } from '@/data/types';
import { reactionSummary, reducer } from '@/store/ophase-store';
import { runRemote } from '@/store/remote-actions';
import { makeState } from '@/test/fixtures';

const rec = (fields: Record<string, unknown>) => ({ collectionId: 'c', collectionName: 'x', ...fields }) as never;
const kim: AuthUser = { id: 'u1', name: 'Kim', email: 'k@x.de', role: 'ersti' };
const reaction = (id: string, messageId: string, key: string, userId?: string, senderName = 'X'): Reaction => ({
  id,
  messageId,
  key,
  userId,
  senderName,
});
const message = (id: string, chatId: string) => ({
  id,
  chatId,
  text: 'hi',
  authorId: 'u2',
  authorName: 'Sam',
  authorIsTutor: false,
  createdAt: 1,
});

it('maps reactions from the app and from Matrix', () => {
  expect(toReaction(rec({ id: 'r1', message: 'm1', key: '👍', user: 'u1', senderName: 'Kim' }))).toEqual({
    id: 'r1',
    messageId: 'm1',
    key: '👍',
    userId: 'u1',
    senderName: 'Kim',
  });
  expect(toReaction(rec({ id: 'r2', message: 'm1', key: '🎉', user: '', senderName: 'anna (Discord)' })).userId).toBeUndefined();
});

it('loads reactions with an account only', () => {
  expect(readableCollections()).not.toContain('reactions');
  expect(readableCollections(kim)).toContain('reactions');
});

describe('reactionSummary', () => {
  const list = [
    reaction('1', 'm1', '👍', 'u2', 'Sam'),
    reaction('2', 'm1', '🎉', 'u1', 'Kim'),
    reaction('3', 'm1', '👍', 'u1', 'Kim'),
    reaction('4', 'm1', '👍', undefined, 'anna (Discord)'),
    reaction('5', 'm2', '👍', 'u1', 'Kim'),
  ];
  it('groups per emoji in the order they came, marks your own', () => {
    expect(reactionSummary(list, 'm1', 'u1')).toEqual([
      { key: '👍', count: 3, mine: true, names: ['Sam', 'Kim', 'anna (Discord)'] },
      { key: '🎉', count: 1, mine: true, names: ['Kim'] },
    ]);
  });
  it('marks nothing as yours without an account', () => {
    expect(reactionSummary(list, 'm1').every((r) => !r.mine)).toBe(true);
    expect(reactionSummary(list, 'nope', 'u1')).toEqual([]);
  });
});

describe('toggleReaction', () => {
  function fakePb() {
    const api = {
      create: jest.fn(async (data: Record<string, unknown>) => ({ id: 'new', collectionId: 'c', collectionName: 'reactions', ...data })),
      delete: jest.fn(async () => true),
    };
    return { pb: { collection: jest.fn(() => api) } as unknown as PocketBase, api };
  }

  it('adds your reaction', async () => {
    const { pb, api } = fakePb();
    const events = await runRemote(pb, { type: 'toggleReaction', messageId: 'm1', key: '👍' }, makeState(), kim);
    expect(api.create).toHaveBeenCalledWith({ message: 'm1', key: '👍', user: 'u1' });
    expect(events[0]).toMatchObject({ collection: 'reactions', action: 'create' });
  });

  it("takes your own back, but never someone else's", async () => {
    const { pb, api } = fakePb();
    const state = makeState({ reactions: [reaction('r-sam', 'm1', '👍', 'u2'), reaction('r-me', 'm1', '👍', 'u1')] });
    await runRemote(pb, { type: 'toggleReaction', messageId: 'm1', key: '👍' }, state, kim);
    expect(api.delete).toHaveBeenCalledWith('r-me');
    expect(api.create).not.toHaveBeenCalled();
  });

  it('needs an account', async () => {
    const { pb } = fakePb();
    await expect(runRemote(pb, { type: 'toggleReaction', messageId: 'm1', key: '👍' }, makeState())).rejects.toThrow();
  });
});

describe('reducer', () => {
  it('adds live reactions', () => {
    const next = reducer(makeState(), {
      type: 'remoteEvent',
      event: { collection: 'reactions', action: 'create', record: rec({ id: 'r1', message: 'm1', key: '❤️', user: 'u2', senderName: 'Sam' }) },
    });
    expect(next.reactions.map((r) => r.key)).toEqual(['❤️']);
  });

  it('drops the reactions of a deleted message', () => {
    const state = makeState({
      messages: [message('m1', 'c-all'), message('m2', 'c-all')],
      reactions: [reaction('r1', 'm1', '👍'), reaction('r2', 'm2', '👍')],
    });
    const next = reducer(state, { type: 'remoteEvent', event: { collection: 'messages', action: 'delete', record: rec({ id: 'm1' }) } });
    expect(next.messages.map((m) => m.id)).toEqual(['m2']);
    expect(next.reactions.map((r) => r.id)).toEqual(['r2']);
  });

  it('drops the reactions in a deleted or left chat', () => {
    const state = makeState({
      messages: [message('m1', 'g1'), message('m2', 'c-all')],
      reactions: [reaction('r1', 'm1', '👍'), reaction('r2', 'm2', '👍')],
    });
    const next = reducer(state, { type: 'remoteEvent', event: { collection: 'chats', action: 'delete', record: rec({ id: 'g1' }) } });
    expect(next.reactions.map((r) => r.id)).toEqual(['r2']);
  });

  it('forgets reactions on logout', () => {
    const next = reducer(makeState({ reactions: [reaction('r1', 'm1', '👍')] }), { type: 'clearRemote' });
    expect(next.reactions).toEqual([]);
  });
});
