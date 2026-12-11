import AsyncStorage from '@react-native-async-storage/async-storage';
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

import { getPb, isRemote, whenAuthLoaded } from '@/backend/pb';
import { COLLECTIONS, loadAll, type RealtimeEvent, type RemoteData, subscribeAll, toAuthUser } from '@/backend/remote';
import { seedState } from '@/data/seed';
import type {
  Announcement,
  AuthUser,
  ChatMessage,
  DayIndex,
  Id,
  OEvent,
  OPhaseState,
  Role,
  Task,
  Ticket,
  TicketOffer,
  Tutor,
} from '@/data/types';
import { runRemote } from '@/store/remote-actions';

/**
 * App state in two modes:
 * - Local demo mode (no EXPO_PUBLIC_PB_URL): everything lives on the device (AsyncStorage,
 *   localStorage on web) and the reducer below applies every action.
 * - Server mode: actions are sent to PocketBase (see remote-actions.ts) and the results,
 *   plus everyone else's changes, arrive as realtime events. Only device settings are stored.
 */

const STORAGE_KEY = 'schildi-app/state/v1';

export type Action =
  | { type: 'hydrate'; state: OPhaseState }
  | { type: 'reset' }
  | { type: 'setMe'; tutorId?: Id }
  | { type: 'setRole'; role?: Role }
  | { type: 'addAnnouncement'; text: string; authorId?: Id }
  | { type: 'togglePin'; announcementId: Id }
  | { type: 'removeAnnouncement'; announcementId: Id }
  | { type: 'addOffer'; offer: Omit<TicketOffer, 'id' | 'createdAt'> }
  | { type: 'updateOffer'; offerId: Id; patch: Partial<Omit<TicketOffer, 'id'>> }
  | { type: 'removeOffer'; offerId: Id }
  | { type: 'addTicket'; offerId: Id; holderName: string; paid: boolean; collectedBy?: Id; userId?: Id }
  | { type: 'setTicketPaid'; ticketId: Id; paid: boolean; collectedBy?: Id }
  | { type: 'toggleCheckIn'; ticketId: Id }
  | { type: 'removeTicket'; ticketId: Id }
  | { type: 'addTutor'; name: string; study?: string }
  | { type: 'removeTutor'; tutorId: Id }
  | { type: 'addEvent'; event: Omit<OEvent, 'id' | 'leadIds'> }
  | { type: 'updateEvent'; eventId: Id; patch: Partial<Omit<OEvent, 'id'>> }
  | { type: 'removeEvent'; eventId: Id }
  | { type: 'toggleLead'; eventId: Id; tutorId: Id }
  | { type: 'addTask'; title: string; eventId?: Id; assigneeIds?: Id[] }
  | { type: 'toggleTask'; taskId: Id }
  | { type: 'toggleAssignee'; taskId: Id; tutorId: Id }
  | { type: 'removeTask'; taskId: Id }
  | { type: 'sendMessage'; text: string }
  | { type: 'removeMessage'; messageId: Id }
  // Server mode only
  | { type: 'remoteLoaded'; data: Partial<RemoteData> }
  | { type: 'remoteEvent'; event: RealtimeEvent }
  | { type: 'clearRemote' };

/** Actions that only touch this device; all others go to PocketBase in server mode. */
export const DEVICE_ACTIONS = new Set<Action['type']>(['hydrate', 'setRole', 'setMe', 'remoteLoaded', 'remoteEvent', 'clearRemote']);

const newId = (prefix: string) =>
  `${prefix}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

/** Local mode: 6 characters, without easily confused ones (0/O, 1/I/L). */
function ticketCode() {
  const alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) code += alphabet[Math.floor(Math.random() * alphabet.length)];
  return code;
}

const toggle = (ids: Id[], id: Id) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]);

export function reducer(state: OPhaseState, action: Action): OPhaseState {
  switch (action.type) {
    case 'hydrate':
      return action.state;
    case 'reset':
      // Keep device settings, reset shared data
      return { ...seedState, role: state.role, meId: undefined };
    case 'setMe':
      return { ...state, meId: action.tutorId };
    case 'setRole':
      return { ...state, role: action.role };
    case 'addAnnouncement': {
      const a: Announcement = {
        id: newId('a'),
        text: action.text.trim(),
        createdAt: Date.now(),
        authorId: action.authorId,
      };
      return { ...state, announcements: [...state.announcements, a] };
    }
    case 'togglePin':
      return {
        ...state,
        announcements: state.announcements.map((a) =>
          a.id === action.announcementId ? { ...a, pinned: !a.pinned } : a,
        ),
      };
    case 'addOffer': {
      const offer: TicketOffer = { ...action.offer, id: newId('o'), createdAt: Date.now() };
      return { ...state, ticketOffers: [...state.ticketOffers, offer] };
    }
    case 'updateOffer':
      return {
        ...state,
        ticketOffers: state.ticketOffers.map((o) => (o.id === action.offerId ? { ...o, ...action.patch } : o)),
      };
    case 'removeOffer':
      return {
        ...state,
        ticketOffers: state.ticketOffers.filter((o) => o.id !== action.offerId),
        tickets: state.tickets.filter((t) => t.offerId !== action.offerId),
      };
    case 'addTicket': {
      const now = Date.now();
      const ticket: Ticket = {
        id: newId('x'),
        offerId: action.offerId,
        holderName: action.holderName.trim(),
        userId: action.userId,
        code: ticketCode(),
        paid: action.paid,
        collectedBy: action.paid ? action.collectedBy : undefined,
        paidAt: action.paid ? now : undefined,
        checkedIn: false,
        createdAt: now,
      };
      return { ...state, tickets: [...state.tickets, ticket] };
    }
    case 'setTicketPaid':
      return {
        ...state,
        tickets: state.tickets.map((t) =>
          t.id === action.ticketId
            ? {
                ...t,
                paid: action.paid,
                collectedBy: action.paid ? action.collectedBy : undefined,
                paidAt: action.paid ? Date.now() : undefined,
              }
            : t,
        ),
      };
    case 'toggleCheckIn':
      return {
        ...state,
        tickets: state.tickets.map((t) => (t.id === action.ticketId ? { ...t, checkedIn: !t.checkedIn } : t)),
      };
    case 'removeTicket':
      return { ...state, tickets: state.tickets.filter((t) => t.id !== action.ticketId) };
    case 'removeAnnouncement':
      return { ...state, announcements: state.announcements.filter((a) => a.id !== action.announcementId) };
    case 'addTutor': {
      const tutor: Tutor = { id: newId('t'), name: action.name.trim(), study: action.study };
      return { ...state, tutors: [...state.tutors, tutor] };
    }
    case 'removeTutor':
      return {
        ...state,
        meId: state.meId === action.tutorId ? undefined : state.meId,
        tutors: state.tutors.filter((t) => t.id !== action.tutorId),
        events: state.events.map((e) => ({ ...e, leadIds: e.leadIds.filter((id) => id !== action.tutorId) })),
        tasks: state.tasks.map((t) => ({
          ...t,
          assigneeIds: t.assigneeIds.filter((id) => id !== action.tutorId),
        })),
      };
    case 'addEvent':
      return { ...state, events: [...state.events, { ...action.event, id: newId('e'), leadIds: [] }] };
    case 'updateEvent':
      return {
        ...state,
        events: state.events.map((e) => (e.id === action.eventId ? { ...e, ...action.patch } : e)),
      };
    case 'removeEvent':
      return {
        ...state,
        events: state.events.filter((e) => e.id !== action.eventId),
        tasks: state.tasks.map((t) => (t.eventId === action.eventId ? { ...t, eventId: undefined } : t)),
      };
    case 'toggleLead':
      return {
        ...state,
        events: state.events.map((e) =>
          e.id === action.eventId ? { ...e, leadIds: toggle(e.leadIds, action.tutorId) } : e,
        ),
      };
    case 'addTask': {
      const task: Task = {
        id: newId('k'),
        title: action.title.trim(),
        eventId: action.eventId,
        assigneeIds: action.assigneeIds ?? [],
        done: false,
        createdAt: Date.now(),
      };
      return { ...state, tasks: [...state.tasks, task] };
    }
    case 'toggleTask':
      return {
        ...state,
        tasks: state.tasks.map((t) => (t.id === action.taskId ? { ...t, done: !t.done } : t)),
      };
    case 'toggleAssignee':
      return {
        ...state,
        tasks: state.tasks.map((t) =>
          t.id === action.taskId ? { ...t, assigneeIds: toggle(t.assigneeIds, action.tutorId) } : t,
        ),
      };
    case 'removeTask':
      return { ...state, tasks: state.tasks.filter((t) => t.id !== action.taskId) };
    case 'sendMessage': {
      // Local mode only has one person, but keep the chat usable for trying it out
      const msg: ChatMessage = {
        id: newId('m'),
        text: action.text.trim(),
        authorId: state.meId ?? 'local',
        authorName: state.tutors.find((t) => t.id === state.meId)?.name ?? 'Ich',
        authorIsTutor: state.role === 'tutor',
        createdAt: Date.now(),
      };
      return { ...state, messages: [...state.messages, msg] };
    }
    case 'removeMessage':
      return { ...state, messages: state.messages.filter((m) => m.id !== action.messageId) };
    case 'remoteLoaded':
      return { ...state, ...action.data };
    case 'clearRemote':
      return { ...state, tasks: [], tickets: [], messages: [], tutors: [], erstis: [] };
    case 'remoteEvent':
      return applyRealtime(state, action.event);
  }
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
    const person = { id: record.id, name: record.name || record.email };
    const tutors = state.tutors.filter((t) => t.id !== record.id);
    const erstis = state.erstis.filter((e) => e.id !== record.id);
    if (action === 'delete') return { ...state, tutors, erstis };
    return record.role === 'tutor'
      ? { ...state, tutors: [...tutors, person], erstis }
      : { ...state, tutors, erstis: [...erstis, person] };
  }
  const { key, map } = COLLECTIONS[collection];
  const list = state[key] as { id: Id }[];
  const toItem = map as (r: typeof record) => { id: Id };
  let next = action === 'delete' ? list.filter((x) => x.id !== record.id) : upsert(list, toItem(record));
  if (key === 'events') next = [...(next as OEvent[])].sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0));
  return { ...state, [key]: next };
}

/** Server mode starts empty and fills from PocketBase; local mode starts with the seed data. */
const initialState: OPhaseState = isRemote
  ? { ...seedState, events: [], tasks: [], announcements: [], ticketOffers: [], tickets: [], tutors: [] }
  : seedState;

type StoreValue = {
  state: OPhaseState;
  /**
   * Applies an action. Resolves to false if the server rejected it (the error banner shows why),
   * so screens can keep form input around. Never rejects.
   */
  dispatch: (action: Action) => Promise<boolean>;
  ready: boolean;
  /** Server mode: the logged-in account */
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
};

const StoreContext = createContext<StoreValue | null>(null);

export function OPhaseProvider({ children }: { children: ReactNode }) {
  const [state, localDispatch] = useReducer(reducer, initialState);
  const [ready, setReady] = useState(false);
  const [auth, setAuth] = useState<AuthUser | undefined>();
  const [authReady, setAuthReady] = useState(!isRemote);
  const [error, setError] = useState<string | undefined>();
  // Latest state for server actions that need it (e.g. toggles), without re-creating dispatch
  const stateRef = useRef(state);
  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  // Load what this device saved last time
  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((raw) => {
        if (!raw) return;
        const parsed = JSON.parse(raw) as Partial<OPhaseState>;
        if (parsed?.version !== 1) return;
        // Fill in fields added after the data was first saved; in server mode keep only settings
        const saved = isRemote ? { role: parsed.role } : parsed;
        localDispatch({ type: 'hydrate', state: { ...initialState, ...saved } as OPhaseState });
      })
      .catch((err) => console.warn('Could not load saved O-Phase data', err))
      .finally(() => setReady(true));
  }, []);

  useEffect(() => {
    if (!ready) return;
    const toSave = isRemote ? { version: 1, role: state.role } : state;
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(toSave)).catch((err) =>
      console.warn('Could not save O-Phase data', err),
    );
  }, [state, ready]);

  // Server mode: follow the login state
  useEffect(() => {
    if (!isRemote) return;
    const pb = getPb();
    const update = () => {
      const record = pb.authStore.isValid ? pb.authStore.record : null;
      setAuth(record ? toAuthUser(record) : undefined);
    };
    const unsubscribe = pb.authStore.onChange(update, true);
    // Wait for the saved login to load, then refresh it so a new tutor role takes effect
    (async () => {
      await whenAuthLoaded();
      if (pb.authStore.isValid) {
        await pb.collection('users').authRefresh().catch(() => pb.authStore.clear());
      }
      update();
      setAuthReady(true);
    })();
    return unsubscribe;
  }, []);

  // Server mode: load everything this account may see and subscribe to changes
  const authKey = auth ? `${auth.id}:${auth.role}` : 'anon';
  useEffect(() => {
    if (!isRemote || !authReady) return;
    const pb = getPb();
    let cancelled = false;
    let unsubscribe: (() => void) | undefined;
    localDispatch({ type: 'clearRemote' });
    loadAll(pb, auth)
      .then((data) => !cancelled && localDispatch({ type: 'remoteLoaded', data }))
      .catch((err) => !cancelled && setError(describeError(err)));
    subscribeAll(pb, auth, (event) => localDispatch({ type: 'remoteEvent', event })).then((u) => {
      if (cancelled) u();
      else unsubscribe = u;
    });
    return () => {
      cancelled = true;
      unsubscribe?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authKey, authReady]);

  const dispatch = useCallback(
    async (action: Action) => {
      if (!isRemote || DEVICE_ACTIONS.has(action.type)) {
        localDispatch(action);
        return true;
      }
      try {
        const events = await runRemote(getPb(), action, stateRef.current, auth);
        events.forEach((event) => localDispatch({ type: 'remoteEvent', event }));
        return true;
      } catch (err) {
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

  const logout = useCallback(() => getPb().authStore.clear(), []);

  const deleteAccount = useCallback(async () => {
    const pb = getPb();
    const id = pb.authStore.record?.id;
    if (!id) return;
    await pb.collection('users').delete(id);
    pb.authStore.clear();
  }, []);

  const refreshAuth = useCallback(async () => {
    const pb = getPb();
    if (pb.authStore.isValid) await pb.collection('users').authRefresh();
  }, []);

  const value = useMemo(
    () => ({
      state,
      dispatch,
      ready: ready && authReady,
      auth,
      error,
      clearError: () => setError(undefined),
      login,
      signup,
      logout,
      deleteAccount,
      refreshAuth,
    }),
    [state, dispatch, ready, authReady, auth, error, login, signup, logout, deleteAccount, refreshAuth],
  );
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function describeError(err: unknown): string {
  const e = err as { status?: number; response?: { message?: string; data?: Record<string, { message?: string }> } };
  if (e?.status === 0) return 'Keine Verbindung zum Server.';
  if (e?.status === 403) return 'Dafür fehlen dir die Rechte.';
  const fieldErrors = e?.response?.data && Object.values(e.response.data).map((d) => d?.message).filter(Boolean);
  if (fieldErrors?.length) return fieldErrors.join(' ');
  return e?.response?.message || (err instanceof Error ? err.message : 'Unbekannter Fehler');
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

export function formatDate(ts: number) {
  if (!ts) return '';
  return new Date(ts).toLocaleString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
}

export function formatEuro(cents: number) {
  return (cents / 100).toLocaleString('de-DE', { style: 'currency', currency: 'EUR' });
}

/** Parses "12", "12,50" or "12.5" into cents; undefined if not a valid amount. */
export function parseEuro(input: string): number | undefined {
  const normalized = input.trim().replace(',', '.');
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) return undefined;
  return Math.round(parseFloat(normalized) * 100);
}

/** The tutor using this device: the logged-in account in server mode, "Das bin ich" locally. */
export function useMeId(): Id | undefined {
  const { state, auth } = useOPhase();
  return isRemote ? auth?.id : state.meId;
}
