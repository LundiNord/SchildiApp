import type { Chat, ChatMessage } from '@/data/types';
import { emptyState, reducer } from '@/store/ophase-store';

const chat = (id: string): Chat => ({ id, kind: 'group', name: id, memberIds: [], createdBy: 'u', createdAt: 0 });
const msg = (id: string, chatId: string, createdAt: number): ChatMessage => ({
  id,
  chatId,
  text: id,
  authorId: 'u',
  authorName: 'U',
  authorIsTutor: false,
  createdAt,
});

describe('catching up after a gap (remoteSynced)', () => {
  const before = {
    ...emptyState,
    chats: [chat('a'), chat('b'), chat('gone')],
    // a1 was loaded with "load older"; a3 was deleted while realtime was down
    messages: [msg('a1', 'a', 1), msg('a2', 'a', 2), msg('a3', 'a', 3), msg('b1', 'b', 5), msg('g1', 'gone', 6)],
    messageHasMore: { a: false, b: false, gone: false },
  };

  const after = reducer(before, {
    type: 'remoteSynced',
    data: {
      chats: [chat('a'), chat('b')],
      // the newest page of each chat: a4 and b2 were missed
      messages: [msg('a2', 'a', 2), msg('a4', 'a', 4), msg('b1', 'b', 5), msg('b2', 'b', 7)],
      messageHasMore: { a: true, b: false },
    },
  });

  it('adds missed messages and drops deleted ones, keeping older loaded ones', () => {
    expect(after.messages.map((m) => m.id)).toEqual(['a1', 'a2', 'a4', 'b1', 'b2']);
  });

  it('drops messages of chats no longer visible', () => {
    expect(after.chats.map((c) => c.id)).toEqual(['a', 'b']);
    expect(after.messages.some((m) => m.chatId === 'gone')).toBe(false);
  });

  it('keeps "load older" as it was for chats with older messages loaded', () => {
    expect(after.messageHasMore).toEqual({ a: false, b: false });
  });

  it('replaces other collections like a full load', () => {
    const next = reducer({ ...before, tickets: [] }, { type: 'remoteSynced', data: { tasks: [] } });
    expect(next.messages).toBe(before.messages);
  });
});
