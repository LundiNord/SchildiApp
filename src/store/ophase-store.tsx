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

import { getPb, whenAuthLoaded } from '@/backend/pb';
import { COLLECTIONS, loadAll, type RealtimeEvent, type RemoteData, subscribeAll, toAuthUser } from '@/backend/remote';
import type { Announcement, AuthUser, DayIndex, Id, OEvent, OPhaseState, TicketOffer } from '@/data/types';
import { isStaff } from '@/data/types';
import { runRemote } from '@/store/remote-actions';

/**
 * App state, all on the PocketBase server: actions are sent to the server (see remote-actions.ts)
 * and the results, plus everyone else's changes, arrive as realtime events. Nothing but the
 * login is stored on the device.
 */

/** What screens can do; each one becomes a server request. */
export type Action =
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
  | { type: 'addEvent'; event: Omit<OEvent, 'id' | 'leadIds'> }
  | { type: 'updateEvent'; eventId: Id; patch: Partial<Omit<OEvent, 'id'>> }
  | { type: 'removeEvent'; eventId: Id }
  | { type: 'toggleLead'; eventId: Id; tutorId: Id }
  | { type: 'addTask'; title: string; eventId?: Id; assigneeIds?: Id[] }
  | { type: 'toggleTask'; taskId: Id }
  | { type: 'toggleAssignee'; taskId: Id; tutorId: Id }
  | { type: 'removeTask'; taskId: Id }
  | { type: 'sendMessage'; text: string }
  | { type: 'removeMessage'; messageId: Id };

/** What the server tells the store: a fresh load, a single change, or a logout. */
export type StoreEvent =
  | { type: 'remoteLoaded'; data: Partial<RemoteData> }
  | { type: 'remoteEvent'; event: RealtimeEvent }
  | { type: 'clearRemote' };

export function reducer(state: OPhaseState, event: StoreEvent): OPhaseState {
  switch (event.type) {
    case 'remoteLoaded':
      return { ...state, ...event.data };
    case 'clearRemote':
      return { ...state, tasks: [], tickets: [], messages: [], tutors: [], erstis: [] };
    case 'remoteEvent':
      return applyRealtime(state, event.event);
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
    return isStaff(record.role)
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

/** Empty until the server data arrives. */
export const emptyState: OPhaseState = {
  tutors: [],
  events: [],
  tasks: [],
  announcements: [],
  ticketOffers: [],
  tickets: [],
  messages: [],
  erstis: [],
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
};

const StoreContext = createContext<StoreValue | null>(null);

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

  // Load everything this account may see and subscribe to changes
  const authKey = auth ? `${auth.id}:${auth.role}` : 'anon';
  useEffect(() => {
    if (!authReady) return;
    const pb = getPb();
    let cancelled = false;
    let unsubscribe: (() => void) | undefined;
    apply({ type: 'clearRemote' });
    loadAll(pb, auth)
      .then((data) => !cancelled && apply({ type: 'remoteLoaded', data }))
      .catch((err) => !cancelled && setError(describeError(err)));
    subscribeAll(pb, auth, (event) => apply({ type: 'remoteEvent', event })).then((u) => {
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
      try {
        const events = await runRemote(getPb(), action, stateRef.current, auth);
        events.forEach((event) => apply({ type: 'remoteEvent', event }));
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
      ready: authReady,
      auth,
      error,
      clearError: () => setError(undefined),
      login,
      signup,
      logout,
      deleteAccount,
      refreshAuth,
    }),
    [state, dispatch, authReady, auth, error, login, signup, logout, deleteAccount, refreshAuth],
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

/** The logged-in account's id. */
export function useMeId(): Id | undefined {
  return useOPhase().auth?.id;
}

/** May create or delete ticket offers and set prices: admins only. */
export function useIsOfferAdmin(): boolean {
  return useOPhase().auth?.role === 'admin';
}
