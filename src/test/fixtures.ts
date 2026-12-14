import type { OPhaseState } from '@/data/types';

/** Small, predictable state, as if loaded from the server. */
export function makeState(overrides: Partial<OPhaseState> = {}): OPhaseState {
  return {
    tutors: [
      { id: 't1', name: 'Alex' },
      { id: 't2', name: 'Sam' },
    ],
    events: [
      { id: 'e1', day: 0, title: 'Begrüßung', leadIds: ['t1'], sort: 1 },
      { id: 'e2', day: 1, title: 'Bouldern', leadIds: [], sort: 2 },
    ],
    tasks: [
      { id: 'k1', title: 'Pizza bestellen', eventId: 'e1', assigneeIds: ['t1'], done: false, createdAt: 1 },
      { id: 'k2', title: 'Discord posten', assigneeIds: [], done: true, createdAt: 2 },
    ],
    announcements: [{ id: 'a1', text: 'Hallo', createdAt: 10, pinned: false }],
    ticketOffers: [{ id: 'o1', title: 'Bouldern', priceCents: 1200, eventId: 'e2', createdAt: 0 }],
    tickets: [
      { id: 'x1', offerId: 'o1', holderName: 'Kim', code: 'ABC234', paid: false, checkedIn: false, createdAt: 0 },
    ],
    chats: [
      { id: 'c-info', kind: 'broadcast', name: 'Infos', memberIds: [], createdAt: 0 },
      { id: 'c-all', kind: 'open', name: 'Alle', memberIds: [], createdAt: 0 },
      { id: 'g1', kind: 'group', name: 'Gruppe 1', memberIds: ['u1', 'u2'], createdBy: 'u1', createdAt: 5 },
    ],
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
    ...overrides,
  };
}
