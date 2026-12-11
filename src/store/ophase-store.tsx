import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useState,
} from 'react';

import { seedState } from '@/data/seed';
import type { Announcement, Id, OEvent, OPhaseState, Role, Task, Ticket, TicketOffer, Tutor } from '@/data/types';

/**
 * Local-first store. Everything lives on the device for now (AsyncStorage, which maps to
 * localStorage on web). Swapping in a shared backend later means replacing load/save and
 * dispatching the same actions.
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
  | { type: 'addTicket'; offerId: Id; holderName: string; paid: boolean; collectedBy?: Id }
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
  | { type: 'removeTask'; taskId: Id };

const newId = (prefix: string) =>
  `${prefix}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

/** 6 characters, without easily confused ones (0/O, 1/I/L). */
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
  }
}

type StoreValue = { state: OPhaseState; dispatch: (action: Action) => void; ready: boolean };

const StoreContext = createContext<StoreValue | null>(null);

export function OPhaseProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, seedState);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((raw) => {
        if (!raw) return;
        const parsed = JSON.parse(raw) as OPhaseState;
        // Fill in fields added after the data was first saved
        if (parsed?.version === 1) dispatch({ type: 'hydrate', state: { ...seedState, ...parsed } });
      })
      .catch((err) => console.warn('Could not load saved O-Phase data', err))
      .finally(() => {
        setReady(true);
      });
  }, []);

  useEffect(() => {
    if (!ready) return;
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(state)).catch((err) =>
      console.warn('Could not save O-Phase data', err),
    );
  }, [state, ready]);

  const value = useMemo(() => ({ state, dispatch, ready }), [state, ready]);
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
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
