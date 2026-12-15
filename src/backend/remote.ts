import type PocketBase from 'pocketbase';
import type { RecordModel } from 'pocketbase';

import type {
  Announcement,
  AuthUser,
  Chat,
  ChatMessage,
  DayIndex,
  Ersti,
  Expense,
  Id,
  OEvent,
  Poll,
  PollVote,
  Preferences,
  Reaction,
  Task,
  Ticket,
  TicketOffer,
  Tutor,
} from '@/data/types';
import { isStaff } from '@/data/types';

/**
 * Translates between PocketBase records and the app's types, loads everything the current
 * user may see, and keeps it fresh with realtime subscriptions. Access control lives in the
 * server's API rules (server/pb_migrations), not here.
 */

const time = (s?: string) => (s ? Date.parse(s.replace(' ', 'T')) || 0 : 0);
const opt = (s?: string) => (s ? s : undefined);

export const toEvent = (r: RecordModel): OEvent & { sort: number } => ({
  id: r.id,
  day: (r.day ?? 0) as DayIndex,
  start: opt(r.start),
  end: opt(r.end),
  title: r.title,
  location: opt(r.location),
  mapUrl: opt(r.mapUrl),
  notes: opt(r.notes),
  leadIds: r.leads ?? [],
  sort: r.sort ?? 0,
});

export const toTask = (r: RecordModel): Task => ({
  id: r.id,
  title: r.title,
  eventId: opt(r.event),
  assigneeIds: r.assignees ?? [],
  done: !!r.done,
  createdAt: time(r.created),
});

export const toAnnouncement = (r: RecordModel): Announcement => ({
  id: r.id,
  text: r.text,
  textEn: opt(r.textEn),
  pinned: !!r.pinned,
  authorName: opt(r.authorName),
  createdAt: time(r.created),
});

export const toOffer = (r: RecordModel): TicketOffer => ({
  id: r.id,
  title: r.title,
  priceCents: r.priceCents ?? 0,
  eventId: opt(r.event),
  capacity: r.capacity || undefined,
  createdAt: time(r.created),
});

export const toTicket = (r: RecordModel): Ticket => ({
  id: r.id,
  offerId: r.offer,
  userId: opt(r.user),
  holderName: r.holderName,
  code: r.code,
  paid: !!r.paid,
  paypal: !!r.paypal || undefined,
  paypalUntil: (!r.paid && time(r.paypalUntil)) || undefined,
  method: r.paid ? (r.method === 'card' || r.method === 'paypal' ? r.method : 'cash') : undefined,
  paidCents: r.paid ? Number(r.paidCents) || 0 : undefined,
  collectorName: r.paid ? r.collectorName || undefined : undefined,
  collectedBy: opt(r.collectedBy),
  paidAt: time(r.paidAt) || undefined,
  checkedIn: !!r.checkedIn,
  createdAt: time(r.created),
});

export const toChat = (r: RecordModel): Chat => ({
  id: r.id,
  kind: r.kind,
  name: r.name ?? '',
  memberIds: r.members ?? [],
  createdBy: opt(r.createdBy),
  createdAt: time(r.created),
});

export const toMessage = (r: RecordModel): ChatMessage => ({
  id: r.id,
  chatId: r.chat,
  text: r.text,
  authorId: r.author,
  authorName: r.authorName || '?',
  authorIsTutor: !!r.authorIsTutor,
  createdAt: time(r.created),
});

export const toPreferences = (r: RecordModel): Preferences => ({
  id: r.id,
  userId: r.user,
  alcohol: r.alcohol === 'yes' || r.alcohol === 'no' ? r.alcohol : 'unknown',
  diet: r.diet === 'all' || r.diet === 'vegetarian' || r.diet === 'vegan' ? r.diet : 'unknown',
  note: r.note ?? '',
  updatedAt: time(r.updated),
});

const strings = (v: unknown) => (Array.isArray(v) ? v.map((x) => String(x)) : []);

export const toPoll = (r: RecordModel): Poll => {
  const options = strings(r.options);
  const counts = Array.isArray(r.counts) ? r.counts : [];
  return {
    id: r.id,
    chatId: r.chat ?? '',
    announcementId: opt(r.announcement),
    question: r.question ?? '',
    options,
    counts: options.map((_, i) => Number(counts[i]) || 0),
    voters: r.voters ?? 0,
    closed: !!r.closed,
    createdBy: opt(r.createdBy),
    createdAt: time(r.created),
  };
};

export const toPollVote = (r: RecordModel): PollVote => ({ id: r.id, pollId: r.poll, option: r.option ?? 0 });

export const toExpense = (r: RecordModel): Expense => ({
  id: r.id,
  userId: opt(r.user),
  payerName: r.payerName ?? '',
  title: r.title ?? '',
  shop: opt(r.shop),
  amountCents: r.amountCents ?? 0,
  // Stored as "2026-10-12 12:00:00.000Z"; only the day counts
  date: typeof r.date === 'string' ? r.date.slice(0, 10) : '',
  eventId: opt(r.event),
  note: opt(r.note),
  receipt: opt(r.receipt),
  reimbursed: !!r.reimbursed,
  reimbursedAt: time(r.reimbursedAt) || undefined,
  reimbursedByName: opt(r.reimbursedByName),
  createdAt: time(r.created),
});

/**
 * Address of an expense's receipt photo. Receipts are protected files, so the URL needs a fresh
 * file token (pb.files.getToken(), valid for a few minutes).
 */
export function expenseReceiptUrl(pb: PocketBase, expense: Pick<Expense, 'id' | 'receipt'>, token: string) {
  if (!expense.receipt) return undefined;
  return pb.files.getURL({ id: expense.id, collectionName: 'expenses' }, expense.receipt, { token });
}

export const toReaction = (r: RecordModel): Reaction => ({
  id: r.id,
  messageId: r.message,
  key: r.key ?? '',
  userId: opt(r.user),
  senderName: r.senderName ?? '',
});

export const toErsti = (r: RecordModel): Ersti => ({
  id: r.id,
  name: r.name || r.email,
  createdAt: time(r.created) || undefined,
  qrCode: opt(r.qrCode),
});

/** A user record as a person in the tutor or Ersti list. */
export const toPerson = (r: RecordModel): Tutor => ({
  id: r.id,
  name: r.name || r.email,
  role: r.role === 'admin' || r.role === 'tutor' ? r.role : 'ersti',
  createdAt: time(r.created) || undefined,
});

export const toAuthUser = (r: RecordModel): AuthUser => ({
  id: r.id,
  name: r.name || r.email,
  email: r.email,
  role: r.role === 'admin' || r.role === 'tutor' ? r.role : 'ersti',
  qrCode: opt(r.qrCode),
});

/** Maps a collection name to the state key it fills and its record mapper. */
export const COLLECTIONS = {
  events: { key: 'events', map: toEvent },
  tasks: { key: 'tasks', map: toTask },
  announcements: { key: 'announcements', map: toAnnouncement },
  ticket_offers: { key: 'ticketOffers', map: toOffer },
  tickets: { key: 'tickets', map: toTicket },
  chats: { key: 'chats', map: toChat },
  messages: { key: 'messages', map: toMessage },
  preferences: { key: 'preferences', map: toPreferences },
  polls: { key: 'polls', map: toPoll },
  poll_votes: { key: 'pollVotes', map: toPollVote },
  expenses: { key: 'expenses', map: toExpense },
  reactions: { key: 'reactions', map: toReaction },
} as const;

export type CollectionName = keyof typeof COLLECTIONS | 'users';

export type RemoteData = {
  events: OEvent[];
  tasks: Task[];
  announcements: Announcement[];
  ticketOffers: TicketOffer[];
  tickets: Ticket[];
  chats: Chat[];
  messages: ChatMessage[];
  tutors: Tutor[];
  erstis: Ersti[];
  preferences: Preferences[];
  preferencesLoaded: boolean;
  polls: Poll[];
  pollVotes: PollVote[];
  expenses: Expense[];
  reactions: Reaction[];
  /** Per chat: whether the server has older messages than the ones loaded */
  messageHasMore: Record<Id, boolean>;
  /** True once the first message pages arrived */
  messagesLoaded: boolean;
};

/** Which collections a user may read; skipping the others avoids pointless 403s. */
export function readableCollections(auth?: AuthUser): CollectionName[] {
  // Polls: without an account only those under news posts (server rules)
  const base: CollectionName[] = ['events', 'announcements', 'ticket_offers', 'polls'];
  if (!auth) return base;
  // Everyone logged in: tickets, chats with their polls (own votes only), and the people they
  // may see (server rules decide: Erstis see tutors and the people they share a group with)
  const loggedIn: CollectionName[] = [...base, 'tickets', 'chats', 'messages', 'poll_votes', 'reactions', 'users'];
  // Preferences: Erstis their own, admins everyone's; plain tutors none.
  // Expenses: tutors their own, admins everyone's
  if (auth.role === 'ersti') return [...loggedIn, 'preferences'];
  if (auth.role === 'admin') return [...loggedIn, 'tasks', 'preferences', 'expenses'];
  return [...loggedIn, 'tasks', 'expenses'];
}

/** Messages per page: loaded per chat at start, then on "Ältere Nachrichten laden" */
export const MESSAGE_PAGE = 50;

/** Server time format for filters, e.g. "2026-10-12 10:00:00.000Z" */
const serverTime = (ms: number) => new Date(ms).toISOString().replace('T', ' ');

/**
 * One page of a chat's messages, oldest first: the newest ones, or those up to `before`
 * (a message's createdAt; the caller drops the ones it already has).
 */
export async function loadMessagePage(pb: PocketBase, chatId: Id, before?: number) {
  const filter = before
    ? pb.filter('chat = {:chat} && created <= {:before}', { chat: chatId, before: serverTime(before) })
    : pb.filter('chat = {:chat}', { chat: chatId });
  const page = await pb.collection('messages').getList(1, MESSAGE_PAGE, { filter, sort: '-created' });
  return { messages: page.items.map(toMessage).reverse(), hasMore: page.totalItems > page.items.length };
}

export async function loadAll(pb: PocketBase, auth?: AuthUser): Promise<Partial<RemoteData>> {
  const wanted = readableCollections(auth);
  const out: Partial<RemoteData> = {};
  // Messages come per chat, once the chats are known (below)
  await Promise.all(
    wanted.map(async (name) => {
      if (name === 'users') {
        const users = await pb.collection('users').getFullList({ sort: 'name' });
        out.tutors = users.filter((u) => isStaff(u.role)).map(toPerson);
        out.erstis = users.filter((u) => !isStaff(u.role)).map(toErsti);
        return;
      }
      if (name === 'messages') return;
      const { key, map } = COLLECTIONS[name];
      const sort = name === 'events' ? 'sort,created' : name === 'expenses' ? '-date,-created' : 'created';
      const records = await pb.collection(name).getFullList({ sort });
      const toItem = map as (r: RecordModel) => unknown;
      (out as Record<string, unknown>)[key] = records.map((r) => toItem(r));
      if (name === 'preferences') out.preferencesLoaded = true;
    }),
  );
  if (wanted.includes('messages')) {
    // The newest page of every chat, so a busy chat can't push quiet ones out of view
    const pages = await Promise.all((out.chats ?? []).map(async (chat) => [chat.id, await loadMessagePage(pb, chat.id)] as const));
    out.messages = pages.flatMap(([, page]) => page.messages).sort((a, b) => a.createdAt - b.createdAt);
    out.messageHasMore = Object.fromEntries(pages.map(([id, page]) => [id, page.hasMore]));
    out.messagesLoaded = true;
  }
  return out;
}

export type RealtimeEvent = { collection: CollectionName; action: 'create' | 'update' | 'delete'; record: RecordModel };

/** Subscribes to every readable collection. Returns a function that unsubscribes. */
export async function subscribeAll(
  pb: PocketBase,
  auth: AuthUser | undefined,
  onEvent: (e: RealtimeEvent) => void,
): Promise<() => void> {
  const unsubs = await Promise.all(
    readableCollections(auth).map((name) =>
      pb
        .collection(name)
        .subscribe('*', (e) => onEvent({ collection: name, action: e.action as RealtimeEvent['action'], record: e.record }))
        .catch((err) => {
          console.warn(`Realtime subscription for ${name} failed`, err);
          return () => Promise.resolve();
        }),
    ),
  );
  return () => unsubs.forEach((u) => u());
}

/** 10 characters without easily confused ones; unique per ticket on the server. */
export function newTicketCode() {
  const alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 10; i++) code += alphabet[Math.floor(Math.random() * alphabet.length)];
  return code;
}

const USER_QR_PREFIX = 'schildi:user:';

/** Content of an account's personal QR code: its id and, if known, its secret code. */
export function userQrValue(user: Pick<AuthUser, 'id' | 'qrCode'>) {
  return `${USER_QR_PREFIX}${user.id}${user.qrCode ? `:${user.qrCode}` : ''}`;
}

/** Reads a personal QR code (also the older form without a secret); undefined for any other code. */
export function parseUserQr(data: string): { userId: Id; qrCode?: string } | undefined {
  if (!data.startsWith(USER_QR_PREFIX)) return undefined;
  const [userId, qrCode] = data.slice(USER_QR_PREFIX.length).split(':');
  if (!userId) return undefined;
  return { userId, qrCode: qrCode || undefined };
}
