import type { ChatMessage } from '@/data/types';
import { reducer } from '@/store/ophase-store';
import { formatUnread, initialReadMarks, newestMessageTime, unreadCount } from '@/store/read-marks';
import { makeState } from '@/test/fixtures';

const rec = (fields: Record<string, unknown>) => ({ collectionId: 'c', collectionName: 'x', ...fields }) as never;
const msg = (id: string, chatId: string, createdAt: number, authorId = 'u9'): ChatMessage => ({
  id,
  chatId,
  text: id,
  authorId,
  authorName: 'A',
  authorIsTutor: false,
  createdAt,
});

describe('read marks', () => {
  const messages = [msg('a', 'c-all', 10), msg('b', 'c-all', 20, 'me'), msg('c', 'c-all', 30), msg('d', 'g1', 5)];

  it('newestMessageTime per chat, 0 without messages', () => {
    expect(newestMessageTime(messages, 'c-all')).toBe(30);
    expect(newestMessageTime(messages, 'c-info')).toBe(0);
  });

  it('first start on a device: everything there counts as read', () => {
    const marks = initialReadMarks(makeState().chats, messages);
    expect(marks).toEqual({ 'c-info': 0, 'c-all': 30, g1: 5 });
    expect(unreadCount(messages, 'c-all', marks['c-all'], 'me')).toBe(0);
  });

  it('counts messages by others after the mark; a chat without a mark counts all', () => {
    expect(unreadCount(messages, 'c-all', 10, 'me')).toBe(1); // b is mine, c is new
    expect(unreadCount(messages, 'c-all', undefined, 'me')).toBe(2);
    expect(unreadCount(messages, 'g1', 5, 'me')).toBe(0);
  });

  it('formatUnread adds "+" when every loaded message is unread and older ones exist', () => {
    expect(formatUnread(0, 10, true)).toBe('');
    expect(formatUnread(3, 10, true)).toBe('3');
    expect(formatUnread(50, 50, true)).toBe('50+');
    expect(formatUnread(50, 50, false)).toBe('50');
  });
});

describe('reducer: message pages', () => {
  it('merges an older page in time order, without duplicates', () => {
    const state = makeState({ messages: [msg('m3', 'c-all', 30), msg('x', 'g1', 25)], messageHasMore: { 'c-all': true } });
    const next = reducer(state, {
      type: 'olderLoaded',
      chatId: 'c-all',
      messages: [msg('m1', 'c-all', 10), msg('m2', 'c-all', 20), msg('m3', 'c-all', 30)],
      hasMore: false,
    });
    expect(next.messages.map((m) => m.id)).toEqual(['m1', 'm2', 'x', 'm3']);
    expect(next.messageHasMore).toEqual({ 'c-all': false });
  });

  it('a newly created chat has no older messages; one we only now see might', () => {
    let state = reducer(makeState(), {
      type: 'remoteEvent',
      event: { collection: 'chats', action: 'create', record: rec({ id: 'new', kind: 'group', members: ['u1'] }) },
    });
    expect(state.messageHasMore.new).toBe(false);
    state = reducer(state, {
      type: 'remoteEvent',
      event: { collection: 'chats', action: 'update', record: rec({ id: 'added', kind: 'group', members: ['u1'] }) },
    });
    expect(state.messageHasMore.added).toBeUndefined();
  });

  it('logging out forgets loaded pages', () => {
    const state = makeState({ messageHasMore: { 'c-all': true }, messagesLoaded: true });
    const next = reducer(state, { type: 'clearRemote' });
    expect(next.messageHasMore).toEqual({});
    expect(next.messagesLoaded).toBe(false);
  });
});
