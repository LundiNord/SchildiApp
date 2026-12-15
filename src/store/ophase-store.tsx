import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useMemo,
  useCallback,
  useReducer,
  useRef,
  useState,
} from 'react';

import type PocketBase from 'pocketbase';
import { AppState, Platform } from 'react-native';

import { getPb, whenAuthLoaded } from '@/backend/pb';
import { localeTag, strings } from '@/i18n';
import { stopSharing } from '@/live/live';
import { disablePush } from '@/push/push';
import type { Strings } from '@/i18n/de';
import {
  COLLECTIONS,
  loadAll,
  loadMessagePage,
  type RealtimeEvent,
  type RemoteData,
  subscribeAll,
  toAuthUser,
  toErsti,
  toPerson,
} from '@/backend/remote';
import type {
  AlcoholChoice,
  Announcement,
  AuthUser,
  Chat,
  ChatMessage,
  DayIndex,
  DietChoice,
  Expense,
  Id,
  OEvent,
  OPhaseState,
  PaymentMethod,
  Poll,
  Preferences,
  Reaction,
  Ticket,
  TicketOffer,
} from '@/data/types';
import { isStaff } from '@/data/types';
import { clearAccountSnapshot, loadSnapshot, saveSnapshot } from '@/store/cache';
import {
  clearReadMarks,
  initialReadMarks,
  loadReadMarks,
  newestMessageTime,
  type ReadMarks,
  saveReadMarks,
  unreadCount,
} from '@/store/read-marks';
import { loadPeople, runRemote } from '@/store/remote-actions';

/**
 * App state, all on the PocketBase server: actions are sent to the server (see remote-actions.ts)
 * and the results, plus everyone else's changes, arrive as realtime events. Nothing but the
 * login is stored on the device.
 */

/** What screens can do; each one becomes a server request. */
export type Action =
  /** poll: a poll to post under it (tutors and admins) */
  | { type: 'addAnnouncement'; text: string; textEn?: string; poll?: { question: string; options: string[] } }
  | { type: 'togglePin'; announcementId: Id }
  | { type: 'removeAnnouncement'; announcementId: Id }
  | { type: 'addOffer'; offer: Omit<TicketOffer, 'id' | 'createdAt'> }
  | { type: 'updateOffer'; offerId: Id; patch: Partial<Omit<TicketOffer, 'id'>> }
  | { type: 'removeOffer'; offerId: Id }
  | {
      type: 'addTicket';
      offerId: Id;
      holderName: string;
      paid: boolean;
      /** How it was paid; cash when left out */
      method?: PaymentMethod;
      collectedBy?: Id;
      userId?: Id;
      /** Sold at the door and let in at once (ticket check) */
      checkedIn?: boolean;
    }
  | { type: 'setTicketPaid'; ticketId: Id; paid: boolean; method?: PaymentMethod; collectedBy?: Id }
  | { type: 'toggleCheckIn'; ticketId: Id }
  /** Checks a ticket in (or out) explicitly: at the door, a double scan must not undo it */
  | { type: 'setCheckIn'; ticketId: Id; checkedIn: boolean }
  | { type: 'removeTicket'; ticketId: Id }
  /** The logged-in account reserves a ticket to pay with PayPal (server makes it, with its code) */
  | { type: 'requestPaypalTicket'; offerId: Id }
  | { type: 'addEvent'; event: Omit<OEvent, 'id' | 'leadIds'> }
  | { type: 'updateEvent'; eventId: Id; patch: Partial<Omit<OEvent, 'id'>> }
  | { type: 'removeEvent'; eventId: Id }
  | { type: 'toggleLead'; eventId: Id; tutorId: Id }
  | { type: 'addTask'; title: string; eventId?: Id; assigneeIds?: Id[] }
  | { type: 'toggleTask'; taskId: Id }
  | { type: 'toggleAssignee'; taskId: Id; tutorId: Id }
  | { type: 'removeTask'; taskId: Id }
  | { type: 'sendMessage'; chatId: Id; text: string }
  | { type: 'removeMessage'; messageId: Id }
  /** Adds the own reaction with this emoji, or takes it back if it's there */
  | { type: 'toggleReaction'; messageId: Id; key: string }
  /** memberIds: everyone but yourself; you are always added */
  /** qrCodes: secret codes of people added by scanning their QR code, as proof for the server */
  | { type: 'createGroup'; name: string; memberIds: Id[]; qrCodes?: Record<Id, string> }
  | { type: 'updateGroup'; chatId: Id; name?: string; memberIds?: Id[]; qrCodes?: Record<Id, string> }
  | { type: 'leaveChat'; chatId: Id }
  | { type: 'deleteChat'; chatId: Id }
  /** Polls: started by tutors and admins; everyone in the chat votes once and may change their vote */
  | { type: 'createPoll'; chatId: Id; question: string; options: string[] }
  | { type: 'vote'; pollId: Id; option: number }
  | { type: 'retractVote'; pollId: Id }
  | { type: 'closePoll'; pollId: Id }
  | { type: 'removePoll'; pollId: Id }
  /** The logged-in Ersti's own answers; creates them the first time */
  | { type: 'savePreferences'; alcohol: AlcoholChoice; diet: DietChoice; note: string }
  /** Admins only: removes an account with its tickets, messages and answers */
  | { type: 'deleteUser'; userId: Id }
  /**
   * Staff: creates an expense (no expenseId) or changes an own one that isn't reimbursed yet.
   * receipt: a new receipt photo; removeReceipt: delete the stored one.
   */
  | { type: 'saveExpense'; expenseId?: Id; expense: ExpenseInput; receipt?: ReceiptFile; removeReceipt?: boolean }
  | { type: 'removeExpense'; expenseId: Id }
  /** Admins only */
  | { type: 'setReimbursed'; expenseId: Id; reimbursed: boolean };

export type ExpenseInput = {
  title: string;
  shop?: string;
  amountCents: number;
  /** YYYY-MM-DD */
  date: string;
  eventId?: Id;
  note?: string;
};

/** A picked receipt photo: on phones a local file URI, in the browser the File itself. */
export type ReceiptFile = { uri: string; name: string; mimeType: string; file?: Blob };

/** What the server tells the store: a fresh load, a single change, or a logout. */
export type StoreEvent =
  | { type: 'remoteLoaded'; data: Partial<RemoteData> }
  /** A fresh copy fetched to catch up after a gap (background, lost connection): see mergeSynced */
  | { type: 'remoteSynced'; data: Partial<RemoteData> }
  | { type: 'remoteEvent'; event: RealtimeEvent }
  /** An older page of one chat's messages ("Ältere Nachrichten laden") */
  | { type: 'olderLoaded'; chatId: Id; messages: ChatMessage[]; hasMore: boolean }
  | { type: 'clearRemote' };

export function reducer(state: OPhaseState, event: StoreEvent): OPhaseState {
  switch (event.type) {
    case 'remoteLoaded':
      return { ...state, ...event.data };
    case 'remoteSynced':
      return mergeSynced(state, event.data);
    case 'clearRemote':
      return {
        ...state,
        tasks: [],
        tickets: [],
        chats: [],
        messages: [],
        tutors: [],
        erstis: [],
        preferences: [],
        preferencesLoaded: false,
        polls: [],
        pollVotes: [],
        expenses: [],
        reactions: [],
        messageHasMore: {},
        messagesLoaded: false,
      };
    case 'remoteEvent':
      return applyRealtime(state, event.event);
    case 'olderLoaded': {
      const known = new Set(state.messages.map((m) => m.id));
      const older = event.messages.filter((m) => !known.has(m.id));
      return {
        ...state,
        // Kept in time order: the chat list and the unread counts rely on it
        messages: [...older, ...state.messages].sort((a, b) => a.createdAt - b.createdAt),
        messageHasMore: { ...state.messageHasMore, [event.chatId]: event.hasMore },
      };
    }
  }
}

/**
 * Takes a fresh copy from the server over the current state, e.g. after the realtime connection
 * was down (anything missed while it was is in the copy, deletions too). Only messages are merged:
 * the copy has the newest page of each chat, so older messages someone loaded ("load older") stay.
 * Messages of chats no longer visible go.
 */
export function mergeSynced(state: OPhaseState, data: Partial<RemoteData>): OPhaseState {
  if (!data.messages) return { ...state, ...data };
  const chats = new Set((data.chats ?? state.chats).map((c) => c.id));
  const oldestFetched = new Map<Id, number>();
  for (const m of data.messages) {
    const oldest = oldestFetched.get(m.chatId);
    if (oldest === undefined || m.createdAt < oldest) oldestFetched.set(m.chatId, m.createdAt);
  }
  // Older than the fetched page of the chat (and so loaded earlier with "load older")
  const keptOlder = state.messages.filter((m) => {
    const oldest = oldestFetched.get(m.chatId);
    return chats.has(m.chatId) && oldest !== undefined && m.createdAt < oldest;
  });
  const hasMore = { ...data.messageHasMore };
  for (const m of keptOlder) hasMore[m.chatId] = state.messageHasMore[m.chatId] ?? false;
  return {
    ...state,
    ...data,
    messages: [...keptOlder, ...data.messages].sort((a, b) => a.createdAt - b.createdAt),
    messageHasMore: hasMore,
  };
}

function upsert<T extends { id: Id }>(list: T[], item: T): T[] {
  const i = list.findIndex((x) => x.id === item.id);
  if (i === -1) return [...list, item];
  const copy = [...list];
  copy[i] = item;
  return copy;
}

function applyRealtime(state: OPhaseState, { collection, action, record }: RealtimeEvent): OPhaseState {
  if (collection === 'users') {
    const tutors = state.tutors.filter((t) => t.id !== record.id);
    const erstis = state.erstis.filter((e) => e.id !== record.id);
    if (action === 'delete') {
      // Their answers go with the account on the server, too
      return { ...state, tutors, erstis, preferences: state.preferences.filter((p) => p.userId !== record.id) };
    }
    return isStaff(record.role)
      ? { ...state, tutors: [...tutors, toPerson(record)], erstis }
      : { ...state, tutors, erstis: [...erstis, toErsti(record)] };
  }
  const { key, map } = COLLECTIONS[collection];
  const list = state[key] as { id: Id }[];
  const toItem = map as (r: typeof record) => { id: Id };
  let next = action === 'delete' ? list.filter((x) => x.id !== record.id) : upsert(list, toItem(record));
  if (key === 'events') next = [...(next as OEvent[])].sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0));
  // A deleted message takes its reactions with it
  if (key === 'messages' && action === 'delete') {
    return { ...state, messages: next as ChatMessage[], reactions: state.reactions.filter((r) => r.messageId !== record.id) };
  }
  // A deleted (or left) chat takes its messages, their reactions and its polls with it
  if (key === 'chats' && action === 'delete') {
    const polls = state.polls.filter((p) => p.chatId !== record.id);
    const pollIds = new Set(polls.map((p) => p.id));
    const messages = state.messages.filter((m) => m.chatId !== record.id);
    const messageIds = new Set(messages.map((m) => m.id));
    return {
      ...state,
      chats: next as Chat[],
      messages,
      reactions: state.reactions.filter((r) => messageIds.has(r.messageId)),
      polls,
      pollVotes: state.pollVotes.filter((v) => pollIds.has(v.pollId)),
    };
  }
  // A brand-new chat has no older messages; chats we only now see (e.g. added to a group) may
  if (key === 'chats' && action === 'create' && state.messageHasMore[record.id] === undefined) {
    return { ...state, chats: next as Chat[], messageHasMore: { ...state.messageHasMore, [record.id]: false } };
  }
  // A deleted news post takes its poll and the own vote on it with it
  if (key === 'announcements' && action === 'delete') {
    const polls = state.polls.filter((p) => p.announcementId !== record.id);
    const pollIds = new Set(polls.map((p) => p.id));
    return {
      ...state,
      announcements: next as Announcement[],
      polls,
      pollVotes: state.pollVotes.filter((v) => pollIds.has(v.pollId)),
    };
  }
  // A deleted poll takes the own vote with it
  if (key === 'polls' && action === 'delete') {
    return { ...state, polls: next as Poll[], pollVotes: state.pollVotes.filter((v) => v.pollId !== record.id) };
  }
  return { ...state, [key]: next };
}

/** Empty until the server data arrives. */
export const emptyState: OPhaseState = {
  tutors: [],
  events: [],
  tasks: [],
  announcements: [],
  ticketOffers: [],
  tickets: [],
  chats: [],
  messages: [],
  erstis: [],
  preferences: [],
  preferencesLoaded: false,
  polls: [],
  pollVotes: [],
  expenses: [],
  reactions: [],
  messageHasMore: {},
  messagesLoaded: false,
};

type StoreValue = {
  state: OPhaseState;
  /**
   * Applies an action. Resolves to false if the server rejected it (the error banner shows why),
   * so screens can keep form input around. Never rejects.
   */
  dispatch: (action: Action) => Promise<boolean>;
  ready: boolean;
  /** The logged-in account, if any */
  auth?: AuthUser;
  /** Last error from the server, shown in a banner */
  error?: string;
  clearError: () => void;
  login: (email: string, password: string) => Promise<void>;
  signup: (name: string, email: string, password: string, activationCode: string) => Promise<void>;
  logout: () => void;
  /** Deletes the logged-in account on the server (tickets and messages go with it) */
  deleteAccount: () => Promise<void>;
  refreshAuth: () => Promise<void>;
  /**
   * Finds or starts the direct chat with someone; undefined if the server refused (see error).
   * qrCode: their secret code from scanning their QR code, needed if you share no chat yet.
   */
  openDirectChat: (userId: Id, qrCode?: string) => Promise<Id | undefined>;
  /** The Ersti's "Vertrauensperson" chat with the admins, created on first use */
  openTrustChat: () => Promise<Id | undefined>;
  /** Loads the next older page of a chat's messages */
  loadOlderMessages: (chatId: Id) => Promise<void>;
  /** Per chat: newest message read on this device; undefined until known */
  readMarks?: ReadMarks;
  /** Marks everything loaded in a chat as read on this device */
  markRead: (chatId: Id) => void;
  /** Set while the server can't be reached; cachedAt = time of the data shown instead */
  offline?: { cachedAt?: number };
  /** Loads everything from the server again */
  retry: () => void;
};

const StoreContext = createContext<StoreValue | null>(null);

/** While offline, how often to ask the server whether it can be reached again */
const OFFLINE_PROBE_MS = 15000;
/** Catching up after a gap (see resync) happens at most this often */
const SYNC_AFTER_MS = 30000;
/** In the background for at least this long: catch up on return (realtime may have missed things) */
const BACKGROUND_SYNC_MS = 30000;

/** Status codes with which the server rejects a login: it was deleted or is no longer valid. */
const isLoginRejected = (err: unknown) => [401, 403, 404].includes((err as { status?: number })?.status ?? -1);

/**
 * The account behind this device's login is gone (e.g. an admin deleted it): drop the login and
 * everything kept on the device for it, like a logout. Push needs no server call: the server
 * deleted the subscriptions with the account.
 */
function endGoneSession(pb: PocketBase) {
  const id = pb.authStore.record?.id;
  pb.authStore.clear();
  stopSharing({ keepRecord: true }).catch(() => {});
  disablePush(pb).catch(() => {});
  if (id) {
    clearReadMarks(id);
    clearAccountSnapshot(id);
  }
}

export function OPhaseProvider({ children }: { children: ReactNode }) {
  const [state, apply] = useReducer(reducer, emptyState);
  const [auth, setAuth] = useState<AuthUser | undefined>();
  const [authReady, setAuthReady] = useState(false);
  const [error, setError] = useState<string | undefined>();
  // Latest state for server actions that need it (e.g. toggles), without re-creating dispatch
  const stateRef = useRef(state);
  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  // Follow the login state
  useEffect(() => {
    const pb = getPb();
    const update = () => {
      const record = pb.authStore.isValid ? pb.authStore.record : null;
      setAuth(record ? toAuthUser(record) : undefined);
    };
    const unsubscribe = pb.authStore.onChange(update, true);
    // Start with the saved login right away (cached data shows at once, also offline), then
    // refresh it so a changed role takes effect. Only a rejected login logs out: without a
    // connection the saved one stays.
    (async () => {
      await whenAuthLoaded();
      update();
      setAuthReady(true);
      if (pb.authStore.isValid) {
        await pb
          .collection('users')
          .authRefresh()
          .catch((err: unknown) => {
            if (isLoginRejected(err)) endGoneSession(pb);
          });
      }
    })();
    return unsubscribe;
  }, []);

  // Load everything this account may see and subscribe to changes. The cached copy shows first
  // (src/store/cache.ts); fresh data from the server replaces it.
  const authKey = auth ? `${auth.id}:${auth.role}` : 'anon';
  const [reloadKey, setReloadKey] = useState(0);
  /** Set while the server can't be reached: the time of the cached data shown instead, if any */
  const [offline, setOffline] = useState<{ cachedAt?: number }>();
  // Only data that came from the server is written back to the cache
  const freshRef = useRef(false);
  /** Counts the full loads, so a catch-up for an earlier login or load is dropped */
  const loadGenRef = useRef(0);
  const lastSyncRef = useRef(0);
  const syncingRef = useRef(false);
  const authRef = useRef(auth);
  useEffect(() => {
    authRef.current = auth;
  }, [auth]);

  /**
   * Catch up after a gap: realtime reconnects by itself, but doesn't replay what happened while it
   * was down (app in the background, lost connection), so fetch everything again and merge it in.
   * Only after a full load, and at most every SYNC_AFTER_MS.
   */
  const resync = useCallback(() => {
    if (!freshRef.current || syncingRef.current || Date.now() - lastSyncRef.current < SYNC_AFTER_MS) return;
    const gen = loadGenRef.current;
    syncingRef.current = true;
    lastSyncRef.current = Date.now();
    loadAll(getPb(), authRef.current)
      .then((data) => {
        if (gen === loadGenRef.current) apply({ type: 'remoteSynced', data });
      })
      .catch(() => undefined) // the next foreground or reconnect tries again
      .finally(() => {
        syncingRef.current = false;
      });
  }, []);

  useEffect(() => {
    if (!authReady) return;
    const pb = getPb();
    const gen = ++loadGenRef.current;
    let cancelled = false;
    let fresh = false;
    let unsubscribe: (() => void) | undefined;
    let unsubscribeConnect: (() => void) | undefined;
    freshRef.current = false;
    apply({ type: 'clearRemote' });
    const snapshot = loadSnapshot(auth).catch(() => undefined);
    snapshot.then((snap) => {
      if (!cancelled && !fresh && snap) apply({ type: 'remoteLoaded', data: snap.data });
    });
    loadAll(pb, auth)
      .then((data) => {
        if (cancelled) return;
        fresh = true;
        freshRef.current = true;
        lastSyncRef.current = Date.now();
        apply({ type: 'remoteLoaded', data });
        setOffline(undefined);
      })
      .catch(async (err: { status?: number }) => {
        if (cancelled) return;
        if (err?.status !== 0) {
          // The server answered, so it's reachable: an error, not "offline"
          setOffline(undefined);
          return setError(describeError(err));
        }
        // No connection: keep showing the cached copy and say how old it is
        const snap = await snapshot;
        if (!cancelled) setOffline({ cachedAt: snap?.savedAt });
      });
    subscribeAll(pb, auth, (event) => {
      // This account was deleted while the app is open
      if (event.collection === 'users' && event.action === 'delete' && event.record.id === auth?.id) {
        endGoneSession(pb);
        setError(strings().errors.accountGone);
        return;
      }
      apply({ type: 'remoteEvent', event });
    }).then((u) => {
      if (cancelled) u();
      else unsubscribe = u;
    });
    // PB_CONNECT comes on every (re)connect of realtime; after the first, events may have been missed
    let connects = 0;
    pb.realtime
      .subscribe('PB_CONNECT', () => {
        if (++connects > 1 && gen === loadGenRef.current) resync();
      })
      .then((u) => {
        if (cancelled) u();
        else unsubscribeConnect = u;
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
      unsubscribe?.();
      unsubscribeConnect?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authKey, authReady, reloadKey]);

  const retry = useCallback(() => setReloadKey((k) => k + 1), []);
  // Back in the foreground while offline: try again
  const offlineRef = useRef(false);
  useEffect(() => {
    offlineRef.current = !!offline;
  }, [offline]);
  // Back after a while in the background: catch up on what realtime may have missed meanwhile
  useEffect(() => {
    let hiddenSince: number | undefined;
    const sub = AppState.addEventListener('change', (next) => {
      if (next !== 'active') {
        hiddenSince ??= Date.now();
        return;
      }
      if (offlineRef.current) retry();
      else if (hiddenSince !== undefined && Date.now() - hiddenSince >= BACKGROUND_SYNC_MS) resync();
      hiddenSince = undefined;
    });
    return () => sub.remove();
  }, [retry, resync]);
  // Offline while the app stays open: reload as soon as the server answers again. A small health
  // check every few seconds, so the full reload only runs once there is a connection
  const isOffline = !!offline;
  useEffect(() => {
    if (!isOffline) return;
    let cancelled = false;
    let probing = false;
    const probe = () => {
      if (probing) return;
      probing = true;
      getPb()
        .health.check()
        .then(
          () => !cancelled && retry(),
          () => undefined,
        )
        .finally(() => {
          probing = false;
        });
    };
    const timer = setInterval(probe, OFFLINE_PROBE_MS);
    // Browsers also say when the connection is back
    const web = Platform.OS === 'web' && typeof window !== 'undefined';
    if (web) window.addEventListener('online', probe);
    return () => {
      cancelled = true;
      clearInterval(timer);
      if (web) window.removeEventListener('online', probe);
    };
  }, [isOffline, retry]);

  // Keep the cache in step with what the server sends, a moment after the last change
  useEffect(() => {
    if (!authReady || !freshRef.current) return;
    const t = setTimeout(() => {
      // Not after a logout in the meantime: that account's cache stays deleted
      const stillLoggedIn = (getPb().authStore.record?.id ?? undefined) === auth?.id;
      if (freshRef.current && stillLoggedIn) saveSnapshot(stateRef.current, auth);
    }, 2000);
    return () => clearTimeout(t);
  }, [state, auth, authReady]);

  // Unread counts: read marks on this device, per account. null = none stored yet
  const [marksState, setMarksState] = useState<{ userId: Id; marks: ReadMarks | null }>();
  const userId = auth?.id;
  const readMarks = marksState && marksState.userId === userId ? (marksState.marks ?? undefined) : undefined;
  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    loadReadMarks(userId).then((marks) => !cancelled && setMarksState({ userId, marks: marks ?? null }));
    return () => {
      cancelled = true;
    };
  }, [userId]);
  // First time on this device: everything already there counts as read
  const firstStart = !!userId && marksState?.userId === userId && marksState.marks === null && state.messagesLoaded;
  useEffect(() => {
    if (!firstStart || !userId) return;
    const marks = initialReadMarks(stateRef.current.chats, stateRef.current.messages);
    saveReadMarks(userId, marks).then(() =>
      setMarksState((cur) => (cur?.userId === userId && cur.marks === null ? { userId, marks } : cur)),
    );
  }, [firstStart, userId]);

  const markRead = useCallback(
    (chatId: Id) => {
      if (!userId) return;
      const newest = newestMessageTime(stateRef.current.messages, chatId);
      setMarksState((cur) => {
        if (!cur || cur.userId !== userId || !cur.marks || (cur.marks[chatId] ?? 0) >= newest) return cur;
        const marks = { ...cur.marks, [chatId]: newest };
        saveReadMarks(userId, marks);
        return { userId, marks };
      });
    },
    [userId],
  );

  const loadOlderMessages = useCallback(async (chatId: Id) => {
    const loaded = stateRef.current.messages.filter((m) => m.chatId === chatId);
    try {
      const page = await loadMessagePage(getPb(), chatId, loaded[0]?.createdAt);
      apply({ type: 'olderLoaded', chatId, messages: page.messages, hasMore: page.hasMore });
    } catch (err) {
      setError(describeError(err));
    }
  }, []);

  const dispatch = useCallback(
    async (action: Action) => {
      try {
        const events = await runRemote(getPb(), action, stateRef.current, auth);
        events.forEach((event) => apply({ type: 'remoteEvent', event }));
        return true;
      } catch (err) {
        // A deleted login fails like a guest ("Failed to create record."): check it before blaming the action
        const pb = getPb();
        if (auth && pb.authStore.isValid) {
          const gone = await pb
            .collection('users')
            .authRefresh()
            .then(() => false, isLoginRejected);
          if (gone) {
            endGoneSession(pb);
            setError(strings().errors.accountGone);
            return false;
          }
        }
        setError(describeError(err));
        return false;
      }
    },
    [auth],
  );

  const login = useCallback(async (email: string, password: string) => {
    await getPb().collection('users').authWithPassword(email.trim(), password);
  }, []);

  const signup = useCallback(async (name: string, email: string, password: string, activationCode: string) => {
    const pb = getPb();
    await pb.collection('users').create({
      name: name.trim(),
      email: email.trim(),
      password,
      passwordConfirm: password,
      // Checked by the server (server/pb_hooks/signup_code.pb.js), not stored
      activationCode: activationCode.trim(),
    });
    await pb.collection('users').authWithPassword(email.trim(), password);
  }, []);

  const logout = useCallback(() => {
    const pb = getPb();
    const id = pb.authStore.record?.id;
    // No more notifications for this account on this device; give up after a few seconds offline
    // Also stops sharing the live location and deletes it from the server
    const stopPush = Promise.race([
      Promise.all([disablePush(pb), stopSharing()]),
      new Promise((resolve) => setTimeout(resolve, 3000)),
    ]);
    stopPush
      .catch(() => {})
      .finally(() => {
        pb.authStore.clear();
        // Read marks and the cached chats are only kept while logged in (privacy section 4).
        // Cleared after the login is gone, so no cache save can sneak in while push stops.
        if (id) {
          clearReadMarks(id);
          clearAccountSnapshot(id);
        }
      });
  }, []);

  const deleteAccount = useCallback(async () => {
    const pb = getPb();
    const id = pb.authStore.record?.id;
    if (!id) return;
    await stopSharing({ keepRecord: true });
    await pb.collection('users').delete(id);
    clearReadMarks(id);
    clearAccountSnapshot(id);
    // The server dropped the subscriptions with the account; drop the browser's too
    disablePush(pb).catch(() => {});
    pb.authStore.clear();
  }, []);

  const refreshAuth = useCallback(async () => {
    const pb = getPb();
    if (pb.authStore.isValid) await pb.collection('users').authRefresh();
  }, []);

  const openDirectChat = useCallback(
    async (userId: Id, qrCode?: string) => {
      if (!auth) return undefined;
      const existing = findDirectChat(stateRef.current.chats, auth.id, userId);
      if (existing) return existing.id;
      try {
        const pb = getPb();
        const record = await pb.collection('chats').create({
          kind: 'direct',
          name: '',
          members: [auth.id, userId],
          createdBy: auth.id,
          ...(qrCode ? { qrCodes: { [userId]: qrCode } } : {}),
        });
        apply({ type: 'remoteEvent', event: { collection: 'chats', action: 'create', record } });
        // Sharing a chat makes the other person's name visible; load it
        for (const event of await loadPeople(pb, [userId], stateRef.current)) apply({ type: 'remoteEvent', event });
        return record.id;
      } catch (err) {
        setError(describeError(err));
        return undefined;
      }
    },
    [auth],
  );

  const openTrustChat = useCallback(async () => {
    if (!auth) return undefined;
    const existing = findTrustChat(stateRef.current.chats, auth.id);
    if (existing) return existing.id;
    try {
      // The server adds the admins (server/pb_hooks/trust_chats.pb.js)
      const record = await getPb().collection('chats').create({ kind: 'trust', name: '', members: [auth.id], createdBy: auth.id });
      apply({ type: 'remoteEvent', event: { collection: 'chats', action: 'create', record } });
      return record.id;
    } catch (err) {
      setError(describeError(err));
      return undefined;
    }
  }, [auth]);

  const value = useMemo(
    () => ({
      state,
      dispatch,
      ready: authReady,
      auth,
      error,
      clearError: () => setError(undefined),
      login,
      signup,
      logout,
      deleteAccount,
      refreshAuth,
      openDirectChat,
      openTrustChat,
      loadOlderMessages,
      readMarks,
      markRead,
      offline,
      retry,
    }),
    [
      state,
      dispatch,
      authReady,
      auth,
      error,
      login,
      signup,
      logout,
      deleteAccount,
      refreshAuth,
      openDirectChat,
      openTrustChat,
      loadOlderMessages,
      readMarks,
      markRead,
      offline,
      retry,
    ],
  );
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

/** PocketBase's own field error codes that people can run into, and how to say them. */
const FIELD_ERRORS: Record<string, (t: Strings, field: string) => string> = {
  validation_required: (t) => t.errors.required,
  validation_not_unique: (t, field) => (field === 'email' ? t.errors.emailTaken : t.errors.notUnique),
  validation_is_email: (t) => t.errors.invalidEmail,
  validation_length_out_of_range: (t) => t.errors.length,
  validation_min_text_constraint: (t) => t.errors.length,
  validation_max_text_constraint: (t) => t.errors.length,
  validation_length_too_short: (t) => t.errors.length,
  validation_length_too_long: (t) => t.errors.length,
};

/** Messages from our server hooks are German; known ones are shown in the app's language. */
const serverMessage = (message: string, t: Strings) =>
  (t.serverMessages as Record<string, string | undefined>)[message.trim()];

export function describeError(err: unknown, t: Strings = strings()): string {
  const e = err as {
    status?: number;
    response?: { message?: string; data?: Record<string, { code?: string; message?: string }> };
  };
  if (e?.status === 0) return t.errors.offline;
  const message = e?.response?.message;
  // Our hooks' own message comes first: PocketBase turns their field details into a generic "Invalid value."
  if (message && serverMessage(message, t)) return serverMessage(message, t)!;
  const fieldErrors =
    e?.response?.data &&
    Object.entries(e.response.data)
      .map(([field, d]) => {
        if (!d?.message) return undefined;
        return serverMessage(d.message, t) ?? FIELD_ERRORS[d.code ?? '']?.(t, field) ?? d.message;
      })
      .filter(Boolean);
  if (fieldErrors?.length) return [...new Set(fieldErrors)].join(' ');
  // Our hooks explain why something is forbidden; PocketBase's own 403 text is generic English
  if (e?.status === 403) return t.errors.forbidden;
  if (e?.status === 400 && message === 'Failed to authenticate.') return t.errors.loginFailed;
  if (e?.status === 404) return t.errors.notFound;
  if (e?.status === 429) return t.errors.tooManyRequests;
  return message || (err instanceof Error ? err.message : t.errors.unknown);
}

export function useOPhase() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useOPhase must be used inside <OPhaseProvider>');
  return ctx;
}

export function useTutorNames() {
  const { state } = useOPhase();
  return useMemo(() => new Map(state.tutors.map((t) => [t.id, t.name])), [state.tutors]);
}

/** Events of one day in plan order: the order they were entered, which tutors can rearrange later. */
export function eventsForDay(events: OEvent[], day: number) {
  return events.filter((e) => e.day === day);
}

/** Today's day in the O-Phase week (Monday = 0 … Saturday = 5); Sunday shows Monday. */
export function todayDayIndex(now = new Date()): DayIndex {
  const weekday = now.getDay(); // 0 = Sunday
  return (weekday === 0 ? 0 : weekday - 1) as DayIndex;
}

/** Pinned first, then newest first. */
export function sortAnnouncements(list: Announcement[]) {
  return [...list].sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned) || b.createdAt - a.createdAt);
}

export function formatDate(ts: number, locale = localeTag()) {
  if (!ts) return '';
  return new Date(ts).toLocaleString(locale, { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
}

export function formatEuro(cents: number, locale = localeTag()) {
  return (cents / 100).toLocaleString(locale, { style: 'currency', currency: 'EUR' });
}

/** Parses "12", "12,50" or "12.5" into cents; undefined if not a valid amount. */
export function parseEuro(input: string): number | undefined {
  const normalized = input.trim().replace(',', '.');
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) return undefined;
  return Math.round(parseFloat(normalized) * 100);
}

/** The logged-in account's id. */
export function useMeId(): Id | undefined {
  return useOPhase().auth?.id;
}

/** Admins: manage ticket offers and prices, accounts, and see the Erstis' answers. */
export function useIsAdmin(): boolean {
  return useOPhase().auth?.role === 'admin';
}

/** The logged-in account's own answers, if given yet. */
export function useMyPreferences(): Preferences | undefined {
  const { state, auth } = useOPhase();
  return auth ? state.preferences.find((p) => p.userId === auth.id) : undefined;
}

/** Logged-in Erstis who haven't answered yet are asked once, on opening the app. */
export function needsPreferences(state: OPhaseState, auth: AuthUser | undefined) {
  return !!auth && auth.role === 'ersti' && state.preferencesLoaded && !state.preferences.some((p) => p.userId === auth.id);
}

/**
 * The ticket offers linked to an event, each with this account's ticket for it (if any). Once the
 * account has a ticket for one of them (e.g. Cocktailabend with or without alcohol), only the
 * offers it has tickets for are listed.
 */
export function eventTicketStatus(
  eventId: Id,
  offers: TicketOffer[],
  tickets: Ticket[],
  userId: Id | undefined,
): { offer: TicketOffer; ticket?: Ticket }[] {
  const linked = offers.filter((o) => o.eventId === eventId);
  const withTicket = linked.map((offer) => ({
    offer,
    ticket: userId ? tickets.find((t) => t.offerId === offer.id && t.userId === userId) : undefined,
  }));
  const owned = withTicket.filter((x) => x.ticket);
  return owned.length ? owned : withTicket;
}

/** Result of checking one person at the door for one offer (ticket check screen). */
export type TicketCheck =
  /** Paid and not in yet: let them in */
  | { kind: 'valid'; ticket: Ticket }
  /** Already checked in once: the ticket may be used twice */
  | { kind: 'alreadyIn'; ticket: Ticket }
  | { kind: 'unpaid'; ticket: Ticket }
  /** No ticket for this offer */
  | { kind: 'none' };

/**
 * Whether a scanned personal QR code is the person's real one. Account ids aren't secret (every
 * message shows its author's), so a QR code made from someone's id alone could pass their ticket
 * off as one's own; the secret part proves it's theirs. Without a known secret (not loaded) the
 * id alone has to do.
 */
export function qrCodeMatches(person: { qrCode?: string } | undefined, scanned: string | undefined): boolean {
  return !person?.qrCode || person.qrCode === scanned;
}

/**
 * Finds the ticket for an offer by the scanned account (QR code) or by the typed ticket code
 * (people without the app), and says what to do at the door.
 */
export function checkTicket(
  offerId: Id,
  tickets: Ticket[],
  who: { userId: Id } | { code: string },
): TicketCheck {
  const matching = tickets.filter(
    (t) =>
      t.offerId === offerId &&
      ('userId' in who ? t.userId === who.userId : t.code === who.code.trim().toUpperCase()),
  );
  // Someone may hold several tickets for one offer (e.g. sold twice, one paid, one not yet):
  // a paid one counts, so they aren't sent away as unpaid
  const ticket = matching.find((t) => t.paid) ?? matching[0];
  if (!ticket) return { kind: 'none' };
  if (!ticket.paid) return { kind: 'unpaid', ticket };
  return ticket.checkedIn ? { kind: 'alreadyIn', ticket } : { kind: 'valid', ticket };
}

export type OfferStats = {
  offer: TicketOffer;
  sold: number;
  paid: number;
  /** Sold but not paid yet */
  open: number;
  checkedIn: number;
  /** Money taken, as recorded at payment time */
  collectedCents: number;
  /** The part of collectedCents paid by card */
  cardCents: number;
  /** The part of collectedCents paid with PayPal */
  paypalCents: number;
  /** Still to collect for unpaid tickets */
  openCents: number;
};

/** What a paid ticket brought in: the amount recorded at payment time (the offer's price then). */
export function paidAmount(ticket: Ticket, offer?: TicketOffer) {
  if (!ticket.paid) return 0;
  // Only tickets the server hasn't recorded yet fall back to the current price
  return ticket.paidCents ?? offer?.priceCents ?? 0;
}

/**
 * Ticket numbers per offer and overall, plus who holds how much cash (collectedBy; card payments
 * don't count there), for
 * settling up after the O-Phase. Paid amounts are the recorded ones; open amounts use the current price.
 */
export function ticketStats(offers: TicketOffer[], tickets: Ticket[]) {
  const perOffer: OfferStats[] = offers.map((offer) => {
    const list = tickets.filter((t) => t.offerId === offer.id);
    const paidList = list.filter((t) => t.paid);
    const paid = paidList.length;
    const sumPaid = (tickets: Ticket[]) => tickets.reduce((total, t) => total + paidAmount(t, offer), 0);
    return {
      offer,
      sold: list.length,
      paid,
      open: list.length - paid,
      checkedIn: list.filter((t) => t.checkedIn).length,
      collectedCents: sumPaid(paidList),
      cardCents: sumPaid(paidList.filter((t) => t.method === 'card')),
      paypalCents: sumPaid(paidList.filter((t) => t.method === 'paypal')),
      openCents: (list.length - paid) * offer.priceCents,
    };
  });
  const sum = (
    key: 'sold' | 'paid' | 'open' | 'checkedIn' | 'collectedCents' | 'cardCents' | 'paypalCents' | 'openCents',
  ) =>
    perOffer.reduce((total, o) => total + o[key], 0);
  const byId = new Map(offers.map((o) => [o.id, o]));
  const cash = new Map<string, { collectorId: Id | ''; collectorName?: string; count: number; cents: number }>();
  for (const t of tickets) {
    const offer = byId.get(t.offerId);
    // Card and PayPal payments go to an account, not into a tutor's pocket
    if (!t.paid || t.method === 'card' || t.method === 'paypal' || !offer) continue;
    // A deleted tutor account still counts, under the name recorded with the payment
    const key = t.collectedBy || (t.collectorName ? `name:${t.collectorName}` : '');
    const entry = cash.get(key) ?? { collectorId: t.collectedBy ?? '', collectorName: t.collectorName, count: 0, cents: 0 };
    cash.set(key, { ...entry, count: entry.count + 1, cents: entry.cents + paidAmount(t, offer) });
  }
  return {
    perOffer,
    totals: {
      sold: sum('sold'),
      paid: sum('paid'),
      open: sum('open'),
      checkedIn: sum('checkedIn'),
      collectedCents: sum('collectedCents'),
      cardCents: sum('cardCents'),
      paypalCents: sum('paypalCents'),
      openCents: sum('openCents'),
    },
    /** Most cash first; collectorId '' = deleted account (see collectorName) or no recorded tutor */
    cashByCollector: [...cash.values()].sort((a, b) => b.cents - a.cents),
  };
}

/** Totals of the Erstis' answers, for admins. */
export function preferenceTotals(list: Preferences[]) {
  const alcohol: Record<AlcoholChoice, number> = { yes: 0, no: 0, unknown: 0 };
  const diet: Record<DietChoice, number> = { all: 0, vegetarian: 0, vegan: 0, unknown: 0 };
  for (const p of list) {
    alcohol[p.alcohol]++;
    diet[p.diet]++;
  }
  return { alcohol, diet, answered: list.length, withNote: list.filter((p) => p.note.trim()).length };
}

// --- chat

/** Names of everyone this account can see: tutors, admins and visible Erstis. */
export function usePersonNames() {
  const { state } = useOPhase();
  return useMemo(
    () => new Map([...state.erstis, ...state.tutors].map((p) => [p.id, p.name])),
    [state.erstis, state.tutors],
  );
}

/** The Ersti's own "Vertrauensperson" chat, if it exists yet. */
export function findTrustChat(chats: Chat[], meId: Id) {
  return chats.find((c) => c.kind === 'trust' && c.createdBy === meId);
}

export function findDirectChat(chats: Chat[], a: Id, b: Id) {
  return chats.find((c) => c.kind === 'direct' && c.memberIds.includes(a) && c.memberIds.includes(b));
}

/** Direct chats go to tutors and admins, or to people you share a group with; tutors reach everyone. */
export function canDirectMessage(personId: Id, auth: AuthUser | undefined, chats: Chat[], tutorIds: Set<Id>) {
  if (!auth || personId === auth.id) return false;
  if (isStaff(auth.role) || tutorIds.has(personId)) return true;
  return chats.some((c) => c.kind === 'group' && c.memberIds.includes(auth.id) && c.memberIds.includes(personId));
}

/** Only tutors and admins write in "Infos". */
export function canWrite(chat: Chat, auth: AuthUser | undefined) {
  return !!auth && (chat.kind !== 'broadcast' || isStaff(auth.role));
}

/** Direct chats are named after the other person; admins see whose "Vertrauensperson" chat it is. */
export function chatTitle(chat: Chat, meId: Id | undefined, names: Map<Id, string>, t: Strings = strings()) {
  if (chat.kind === 'trust') {
    if (!chat.createdBy || chat.createdBy === meId) return t.chat.trust;
    return t.chat.trustOf(names.get(chat.createdBy) ?? t.chat.directFallback);
  }
  if (chat.kind !== 'direct') return chat.name || t.chat.groupFallback;
  const other = chat.memberIds.find((id) => id !== meId);
  return (other && names.get(other)) || t.chat.directFallback;
}

/** Group and direct chats this account isn't in any more are hidden (the server stops sending them). */
export function isVisibleChat(chat: Chat, meId: Id | undefined) {
  return chat.kind === 'broadcast' || chat.kind === 'open' || (!!meId && chat.memberIds.includes(meId));
}

const PINNED_KIND: Partial<Record<Chat['kind'], number>> = { broadcast: 0, open: 1 };

/** "Infos" and "Alle" first, then the rest by most recent activity. */
export function sortChats(chats: Chat[], messages: ChatMessage[]) {
  const last = new Map<Id, number>();
  for (const m of messages) last.set(m.chatId, Math.max(last.get(m.chatId) ?? 0, m.createdAt));
  const activity = (c: Chat) => Math.max(last.get(c.id) ?? 0, c.createdAt);
  return [...chats].sort((a, b) => {
    const pa = PINNED_KIND[a.kind] ?? 2;
    const pb = PINNED_KIND[b.kind] ?? 2;
    return pa - pb || activity(b) - activity(a);
  });
}

/** Newest message of a chat, for the chat list. */
export function lastMessage(messages: ChatMessage[], chatId: Id) {
  for (let i = messages.length - 1; i >= 0; i--) if (messages[i].chatId === chatId) return messages[i];
  return undefined;
}

// --- polls

/** Only tutors and admins start polls, and only where they may write. */
export function canCreatePoll(chat: Chat, auth: AuthUser | undefined) {
  return !!auth && isStaff(auth.role) && canWrite(chat, auth) && isVisibleChat(chat, auth.id);
}

export type TimelineItem = { kind: 'message'; item: ChatMessage } | { kind: 'poll'; item: Poll };

/** Messages and polls of one chat, oldest first. */
export function chatTimeline(messages: ChatMessage[], polls: Poll[], chatId: Id): TimelineItem[] {
  const items: TimelineItem[] = [
    ...messages.filter((m) => m.chatId === chatId).map((item) => ({ kind: 'message' as const, item })),
    ...polls.filter((p) => p.chatId === chatId).map((item) => ({ kind: 'poll' as const, item })),
  ];
  return items.sort((a, b) => a.item.createdAt - b.item.createdAt);
}

// --- unread messages

/** Unread messages per visible chat on this device, and their sum; empty until known. */
export function useUnreadCounts() {
  const { state, auth, readMarks } = useOPhase();
  return useMemo(() => {
    const perChat = new Map<Id, number>();
    let total = 0;
    if (!auth || !readMarks) return { perChat, total };
    for (const chat of state.chats) {
      if (!isVisibleChat(chat, auth.id)) continue;
      const n = unreadCount(state.messages, chat.id, readMarks[chat.id], auth.id);
      if (n) perChat.set(chat.id, n);
      total += n;
    }
    return { perChat, total };
  }, [state.chats, state.messages, auth, readMarks]);
}

/** Expenses newest first: by day of purchase, then by when they were entered. */
export function sortExpenses(list: Expense[]) {
  return [...list].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
}

/** Sums of expenses: all, still open, reimbursed, and per payer (most open money first). */
export function expenseTotals(list: Expense[]) {
  const sum = (items: Expense[]) => items.reduce((total, e) => total + e.amountCents, 0);
  const open = list.filter((e) => !e.reimbursed);
  const byPayer = new Map<string, Expense[]>();
  for (const e of list) {
    // Deleted accounts keep their name on the expense
    const key = e.userId ?? `name:${e.payerName}`;
    byPayer.set(key, [...(byPayer.get(key) ?? []), e]);
  }
  const perPayer = [...byPayer.values()]
    .map((items) => ({
      userId: items[0].userId,
      name: items[0].payerName,
      count: items.length,
      totalCents: sum(items),
      openCents: sum(items.filter((e) => !e.reimbursed)),
    }))
    .sort((a, b) => b.openCents - a.openCents || a.name.localeCompare(b.name));
  return { totalCents: sum(list), openCents: sum(open), reimbursedCents: sum(list) - sum(open), openCount: open.length, perPayer };
}

/** Today as YYYY-MM-DD in local time, the default day of a new expense. */
export function todayIso(now = new Date()) {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** Reads "12.10.2026", "12.10." (this year), "2026-10-12" into YYYY-MM-DD; undefined if not a real day. */
export function parseDay(input: string, now = new Date()): string | undefined {
  const s = input.trim();
  let y: number, m: number, d: number;
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s);
  const de = /^(\d{1,2})\.(\d{1,2})\.(\d{4})?$/.exec(s);
  if (iso) [y, m, d] = [Number(iso[1]), Number(iso[2]), Number(iso[3])];
  else if (de) [d, m, y] = [Number(de[1]), Number(de[2]), de[3] ? Number(de[3]) : now.getFullYear()];
  else return undefined;
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return undefined;
  return date.toISOString().slice(0, 10);
}

/** YYYY-MM-DD as the app's local short date, e.g. "12.10.2026". */
export function formatDay(day: string, locale = localeTag()) {
  const [y, m, d] = day.split('-').map(Number);
  if (!y || !m || !d) return day;
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString(locale, { timeZone: 'UTC', day: '2-digit', month: '2-digit', year: 'numeric' });
}

/** Emoji offered when reacting to a message */
export const QUICK_REACTIONS = ['👍', '❤️', '😂', '😮', '🎉', '🙏'];

export type ReactionSummary = { key: string; count: number; mine: boolean; names: string[] };

/** The reactions on one message, per emoji in the order they first came. */
export function reactionSummary(reactions: Reaction[], messageId: Id, meId?: Id): ReactionSummary[] {
  const byKey = new Map<string, ReactionSummary>();
  for (const r of reactions) {
    if (r.messageId !== messageId) continue;
    const entry = byKey.get(r.key) ?? { key: r.key, count: 0, mine: false, names: [] };
    entry.count += 1;
    if (meId && r.userId === meId) entry.mine = true;
    if (r.senderName) entry.names.push(r.senderName);
    byKey.set(r.key, entry);
  }
  return [...byKey.values()];
}

/** A news post's text in the app's language: English when there is an English version, else German. */
export function announcementText(a: Pick<Announcement, 'text' | 'textEn'>, lang: string) {
  return (lang === 'en' && a.textEn?.trim()) || a.text;
}

/**
 * The server's PayPal link for tickets (PAYPAL_LINK), or '' when PayPal is off or unknown yet.
 * Loaded once per login.
 */
export function usePaypalLink(): string {
  const { auth } = useOPhase();
  const [link, setLink] = useState('');
  const userId = auth?.id;
  useEffect(() => {
    if (!userId) return;
    let active = true;
    getPb()
      .send<{ link?: string }>('/api/schildi/tickets/paypal', { method: 'GET' })
      .then((res) => active && setLink(res.link ?? ''))
      .catch(() => active && setLink(''));
    return () => {
      active = false;
    };
  }, [userId]);
  return userId ? link : '';
}
