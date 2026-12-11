import AsyncStorage from '@react-native-async-storage/async-storage';

import type { Chat, ChatMessage, Id } from '@/data/types';

/**
 * Unread counts, kept on this device only: per chat, the time of the newest message read here.
 * Only times are stored, no message content; logging out deletes them (see privacy section 4).
 */

/** chatId → createdAt of the newest message read on this device */
export type ReadMarks = Record<Id, number>;

const storageKey = (userId: Id) => `schildi-app/chat-read/${userId}`;

/** Undefined if this account never opened the chat list on this device. */
export async function loadReadMarks(userId: Id): Promise<ReadMarks | undefined> {
  try {
    const raw = await AsyncStorage.getItem(storageKey(userId));
    const parsed = raw ? JSON.parse(raw) : undefined;
    return parsed && typeof parsed === 'object' ? (parsed as ReadMarks) : undefined;
  } catch {
    return undefined;
  }
}

export function saveReadMarks(userId: Id, marks: ReadMarks) {
  return AsyncStorage.setItem(storageKey(userId), JSON.stringify(marks)).catch(() => undefined);
}

export function clearReadMarks(userId: Id) {
  return AsyncStorage.removeItem(storageKey(userId)).catch(() => undefined);
}

/** Newest message time of a chat, 0 if it has none loaded. */
export function newestMessageTime(messages: ChatMessage[], chatId: Id) {
  let newest = 0;
  for (const m of messages) if (m.chatId === chatId && m.createdAt > newest) newest = m.createdAt;
  return newest;
}

/**
 * First start on a device: everything already there counts as read, so nobody starts with
 * hundreds of unread messages. Chats that show up later count from their first message.
 */
export function initialReadMarks(chats: Chat[], messages: ChatMessage[]): ReadMarks {
  return Object.fromEntries(chats.map((c) => [c.id, newestMessageTime(messages, c.id)]));
}

/** Messages by others after the read mark; a chat without a mark is new here, so all count. */
export function unreadCount(messages: ChatMessage[], chatId: Id, mark: number | undefined, meId: Id) {
  let count = 0;
  for (const m of messages) if (m.chatId === chatId && m.authorId !== meId && m.createdAt > (mark ?? 0)) count++;
  return count;
}

/** "3", or "50+" when every loaded message is unread and the server has older ones. */
export function formatUnread(count: number, loadedInChat: number, hasMore: boolean | undefined) {
  if (!count) return '';
  return count >= loadedInChat && hasMore ? `${count}+` : String(count);
}
