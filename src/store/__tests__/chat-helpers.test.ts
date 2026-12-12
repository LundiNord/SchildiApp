import type { AuthUser, Chat, ChatMessage } from '@/data/types';
import {
  canDirectMessage,
  canWrite,
  chatTitle,
  findDirectChat,
  findTrustChat,
  isVisibleChat,
  lastMessage,
  sortChats,
} from '@/store/ophase-store';

const ersti: AuthUser = { id: 'e1', name: 'Kim', email: 'k@x.de', role: 'ersti' };
const tutor: AuthUser = { id: 't1', name: 'Alex', email: 'a@x.de', role: 'tutor' };
const admin: AuthUser = { ...tutor, id: 'a1', role: 'admin' };

const chat = (id: string, kind: Chat['kind'], memberIds: string[] = [], createdAt = 0, name = id): Chat => ({
  id,
  kind,
  name,
  memberIds,
  createdAt,
});
const msg = (chatId: string, createdAt: number, id = `${chatId}-${createdAt}`): ChatMessage => ({
  id,
  chatId,
  text: id,
  authorId: 'x',
  authorName: 'X',
  authorIsTutor: false,
  createdAt,
});

const infos = chat('infos', 'broadcast');
const alle = chat('alle', 'open');
const group = chat('g', 'group', ['e1', 'e2']);
const dm = chat('d', 'direct', ['e1', 't1'], 0, '');

describe('canWrite', () => {
  it('lets only staff write in the broadcast chat', () => {
    expect(canWrite(infos, ersti)).toBe(false);
    expect(canWrite(infos, tutor)).toBe(true);
    expect(canWrite(infos, admin)).toBe(true);
    expect(canWrite(alle, ersti)).toBe(true);
    expect(canWrite(alle, undefined)).toBe(false);
  });
});

describe('canDirectMessage', () => {
  const tutorIds = new Set(['t1']);
  it('lets Erstis write to tutors and to people from their groups only', () => {
    expect(canDirectMessage('t1', ersti, [group], tutorIds)).toBe(true);
    expect(canDirectMessage('e2', ersti, [group], tutorIds)).toBe(true);
    expect(canDirectMessage('e3', ersti, [group], tutorIds)).toBe(false);
  });

  it('does not count the shared default chats as a group', () => {
    expect(canDirectMessage('e2', ersti, [alle, infos], tutorIds)).toBe(false);
  });

  it('lets tutors write to anyone, but nobody to themselves or when logged out', () => {
    expect(canDirectMessage('e3', tutor, [], tutorIds)).toBe(true);
    expect(canDirectMessage('t1', tutor, [], tutorIds)).toBe(false);
    expect(canDirectMessage('t1', undefined, [], tutorIds)).toBe(false);
  });
});

describe('findDirectChat', () => {
  it('finds the direct chat of a pair in either order, ignoring groups', () => {
    expect(findDirectChat([group, dm], 't1', 'e1')).toBe(dm);
    expect(findDirectChat([group, dm], 'e1', 'e2')).toBeUndefined();
  });
});

describe('chatTitle', () => {
  const names = new Map([['t1', 'Alex']]);
  it('names direct chats after the other person', () => {
    expect(chatTitle(dm, 'e1', names)).toBe('Alex');
    expect(chatTitle(dm, 't1', names)).toBe('Direktnachricht');
    expect(chatTitle(alle, 'e1', names)).toBe('alle');
    expect(chatTitle(chat('x', 'group', [], 0, ''), 'e1', names)).toBe('Gruppe');
  });
});

describe('isVisibleChat', () => {
  it('shows the default chats to everyone and others only to members', () => {
    expect(isVisibleChat(infos, undefined)).toBe(true);
    expect(isVisibleChat(group, 'e1')).toBe(true);
    expect(isVisibleChat(group, 'e3')).toBe(false);
  });
});

describe('sortChats and lastMessage', () => {
  it('puts Infos and Alle first, then the most recently active chats', () => {
    const quiet = chat('quiet', 'group', ['e1'], 50);
    const messages = [msg('g', 10), msg('d', 100), msg('alle', 999)];
    expect(sortChats([group, quiet, dm, alle, infos], messages).map((c) => c.id)).toEqual([
      'infos',
      'alle',
      'd',
      'quiet',
      'g',
    ]);
  });

  it('finds the newest message of a chat', () => {
    const messages = [msg('g', 1), msg('d', 2), msg('g', 3)];
    expect(lastMessage(messages, 'g')?.createdAt).toBe(3);
    expect(lastMessage(messages, 'x')).toBeUndefined();
  });
});

describe('"Vertrauensperson" chats', () => {
  const trust: Chat = { ...chat('tr', 'trust', ['e1', 'a1'], 0, 'Vertrauensperson'), createdBy: 'e1' };
  const names = new Map([['e1', 'Kim']]);

  it('is called "Vertrauensperson" for the Ersti and names the Ersti for admins', () => {
    expect(chatTitle(trust, 'e1', names)).toBe('Vertrauensperson');
    expect(chatTitle(trust, 'a1', names)).toBe('Vertrauensperson · Kim');
  });

  it('is found only as the Ersti\'s own chat', () => {
    expect(findTrustChat([group, trust], 'e1')).toBe(trust);
    expect(findTrustChat([group, trust], 'a1')).toBeUndefined();
  });

  it('is visible and writable only for its members', () => {
    expect(isVisibleChat(trust, 'e1')).toBe(true);
    expect(isVisibleChat(trust, 'a1')).toBe(true);
    expect(isVisibleChat(trust, 't1')).toBe(false);
    expect(canWrite(trust, ersti)).toBe(true);
    expect(canWrite(trust, admin)).toBe(true);
  });
});
