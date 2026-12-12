import AsyncStorage from '@react-native-async-storage/async-storage';

import { MESSAGE_PAGE } from '@/backend/remote';
import type { AuthUser, Id, OPhaseState } from '@/data/types';
import { isStaff } from '@/data/types';

/**
 * Last state seen from the server, kept on the device so the app opens at once and works
 * offline (read only). The server stays the source of truth: every start loads fresh data and
 * replaces the cached copy completely, so deleted things disappear again.
 *
 * - Public part (week plan, news, ticket offers): for everyone, kept after logout.
 * - Account part (chats, own tickets, tasks): per account, deleted on logout.
 * - Never cached: the Erstis' answers, other people's tickets and the account list, which only
 *   belong on the server (see privacy section 4).
 */

const VERSION = 1;
const PUBLIC_KEY = `schildi-app/cache/v${VERSION}/public`;
const accountKey = (userId: Id) => `schildi-app/cache/v${VERSION}/account/${userId}`;

type PublicSnapshot = Pick<OPhaseState, 'events' | 'announcements' | 'ticketOffers'>;

type AccountSnapshot = Pick<
  OPhaseState,
  'chats' | 'messages' | 'messageHasMore' | 'polls' | 'pollVotes' | 'tutors' | 'erstis' | 'tasks' | 'tickets'
> & {
  /** A changed role loads differently, so its cache doesn't apply */
  role: AuthUser['role'];
};

export type Snapshot = { savedAt: number; data: Partial<OPhaseState> };

export function publicSnapshot(state: OPhaseState): PublicSnapshot {
  return { events: state.events, announcements: state.announcements, ticketOffers: state.ticketOffers };
}

/** What an account may keep on its device; see the file comment for what stays out. */
export function accountSnapshot(state: OPhaseState, auth: AuthUser): AccountSnapshot {
  const staff = isStaff(auth.role);
  // The newest page per chat is enough to read on; older ones load on demand
  const perChat = new Map<Id, number>();
  const messages = [...state.messages]
    .reverse()
    .filter((m) => {
      const n = (perChat.get(m.chatId) ?? 0) + 1;
      perChat.set(m.chatId, n);
      return n <= MESSAGE_PAGE;
    })
    .reverse();
  const trimmed = new Set([...perChat].filter(([, n]) => n > MESSAGE_PAGE).map(([id]) => id));
  // Names only of people this account shares a chat with (tutors are visible to everyone)
  const inChats = new Set(state.chats.flatMap((c) => c.memberIds));
  return {
    role: auth.role,
    chats: state.chats,
    messages,
    messageHasMore: Object.fromEntries(
      Object.entries(state.messageHasMore).map(([id, more]) => [id, more || trimmed.has(id)]),
    ),
    polls: state.polls,
    pollVotes: state.pollVotes,
    tutors: state.tutors.map(({ id, name, role }) => ({ id, name, role })),
    erstis: state.erstis.filter((e) => inChats.has(e.id)).map(({ id, name }) => ({ id, name })),
    // Tutors' task list; Erstis only see their own tickets, tutors everyone's (stays on the server)
    tasks: staff ? state.tasks : [],
    tickets: staff ? [] : state.tickets.filter((t) => t.userId === auth.id),
  };
}

async function read<T>(key: string): Promise<{ savedAt: number; data: T } | undefined> {
  try {
    const raw = await AsyncStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : undefined;
    return parsed && typeof parsed.savedAt === 'number' && parsed.data ? parsed : undefined;
  } catch {
    return undefined;
  }
}

/** The cached state for this account (or only the public part when logged out). */
export async function loadSnapshot(auth: AuthUser | undefined): Promise<Snapshot | undefined> {
  const [pub, account] = await Promise.all([
    read<PublicSnapshot>(PUBLIC_KEY),
    auth ? read<AccountSnapshot>(accountKey(auth.id)) : Promise.resolve(undefined),
  ]);
  const usable = account && account.data.role === auth?.role ? account : undefined;
  if (!pub && !usable) return undefined;
  const { role: _role, ...accountData } = usable?.data ?? ({} as Partial<AccountSnapshot>);
  return {
    savedAt: Math.min(pub?.savedAt ?? Infinity, usable?.savedAt ?? Infinity),
    data: { ...pub?.data, ...accountData },
  };
}

/** Writes the current state; storage errors (e.g. a full browser storage) are ignored. */
export async function saveSnapshot(state: OPhaseState, auth: AuthUser | undefined) {
  const savedAt = Date.now();
  const write = (key: string, data: unknown) =>
    AsyncStorage.setItem(key, JSON.stringify({ savedAt, data })).catch(() => undefined);
  await write(PUBLIC_KEY, publicSnapshot(state));
  if (auth) await write(accountKey(auth.id), accountSnapshot(state, auth));
}

/** On logout and account deletion: the account part goes, the public part stays. */
export function clearAccountSnapshot(userId: Id) {
  return AsyncStorage.removeItem(accountKey(userId)).catch(() => undefined);
}
