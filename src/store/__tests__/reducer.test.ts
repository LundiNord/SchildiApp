import { seedState } from '@/data/seed';
import { reducer } from '@/store/ophase-store';

import { makeState } from '@/test/fixtures';

const CODE_ALPHABET = /^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]+$/;

describe('reducer: device settings', () => {
  it('hydrate replaces the whole state', () => {
    const next = makeState({ role: 'tutor' });
    expect(reducer(makeState(), { type: 'hydrate', state: next })).toBe(next);
  });

  it('setRole and setMe only change their field', () => {
    const state = makeState();
    expect(reducer(state, { type: 'setRole', role: 'ersti' })).toEqual({ ...state, role: 'ersti' });
    expect(reducer(state, { type: 'setMe', tutorId: 't2' })).toEqual({ ...state, meId: 't2' });
  });

  it('reset restores the seed data but keeps the role and forgets meId', () => {
    const state = makeState({ role: 'tutor', meId: 't1' });
    const next = reducer(state, { type: 'reset' });
    expect(next).toEqual({ ...seedState, role: 'tutor', meId: undefined });
  });
});

describe('reducer: announcements', () => {
  it('adds a trimmed announcement', () => {
    const next = reducer(makeState(), { type: 'addAnnouncement', text: '  Neu!  ', authorId: 't1' });
    const added = next.announcements.at(-1)!;
    expect(added).toMatchObject({ text: 'Neu!', authorId: 't1' });
    expect(added.id).toMatch(/^a/);
    expect(next.announcements).toHaveLength(2);
  });

  it('toggles pinned and removes', () => {
    let state = reducer(makeState(), { type: 'togglePin', announcementId: 'a1' });
    expect(state.announcements[0].pinned).toBe(true);
    state = reducer(state, { type: 'togglePin', announcementId: 'a1' });
    expect(state.announcements[0].pinned).toBe(false);
    state = reducer(state, { type: 'removeAnnouncement', announcementId: 'a1' });
    expect(state.announcements).toEqual([]);
  });
});

describe('reducer: tickets', () => {
  it('adds an unpaid ticket without payment info', () => {
    const next = reducer(makeState(), { type: 'addTicket', offerId: 'o1', holderName: ' Lea ', paid: false, collectedBy: 't1' });
    const t = next.tickets.at(-1)!;
    expect(t).toMatchObject({ offerId: 'o1', holderName: 'Lea', paid: false, checkedIn: false });
    expect(t.collectedBy).toBeUndefined();
    expect(t.paidAt).toBeUndefined();
    expect(t.code).toHaveLength(6);
    expect(t.code).toMatch(CODE_ALPHABET);
  });

  it('adds a paid ticket with collector and paidAt', () => {
    const next = reducer(makeState(), { type: 'addTicket', offerId: 'o1', holderName: 'Lea', paid: true, collectedBy: 't2' });
    const t = next.tickets.at(-1)!;
    expect(t.collectedBy).toBe('t2');
    expect(t.paidAt).toBe(t.createdAt);
  });

  it('setTicketPaid sets and clears payment info', () => {
    let state = reducer(makeState(), { type: 'setTicketPaid', ticketId: 'x1', paid: true, collectedBy: 't1' });
    expect(state.tickets[0]).toMatchObject({ paid: true, collectedBy: 't1' });
    expect(state.tickets[0].paidAt).toEqual(expect.any(Number));
    state = reducer(state, { type: 'setTicketPaid', ticketId: 'x1', paid: false, collectedBy: 't1' });
    expect(state.tickets[0]).toMatchObject({ paid: false, collectedBy: undefined, paidAt: undefined });
  });

  it('toggles check-in and removes a ticket', () => {
    let state = reducer(makeState(), { type: 'toggleCheckIn', ticketId: 'x1' });
    expect(state.tickets[0].checkedIn).toBe(true);
    state = reducer(state, { type: 'removeTicket', ticketId: 'x1' });
    expect(state.tickets).toEqual([]);
  });

  it('removing an offer also removes its tickets', () => {
    const next = reducer(makeState(), { type: 'removeOffer', offerId: 'o1' });
    expect(next.ticketOffers).toEqual([]);
    expect(next.tickets).toEqual([]);
  });

  it('adds and updates an offer', () => {
    let state = reducer(makeState(), { type: 'addOffer', offer: { title: 'Beitrag', priceCents: 500 } });
    expect(state.ticketOffers.at(-1)).toMatchObject({ title: 'Beitrag', priceCents: 500 });
    state = reducer(state, { type: 'updateOffer', offerId: 'o1', patch: { priceCents: 1500 } });
    expect(state.ticketOffers[0]).toMatchObject({ title: 'Bouldern', priceCents: 1500 });
  });
});

describe('reducer: tutors, events and tasks', () => {
  it('removing a tutor unassigns them everywhere and clears meId', () => {
    const next = reducer(makeState({ meId: 't1' }), { type: 'removeTutor', tutorId: 't1' });
    expect(next.tutors.map((t) => t.id)).toEqual(['t2']);
    expect(next.meId).toBeUndefined();
    expect(next.events[0].leadIds).toEqual([]);
    expect(next.tasks[0].assigneeIds).toEqual([]);
  });

  it('removing another tutor keeps meId', () => {
    expect(reducer(makeState({ meId: 't1' }), { type: 'removeTutor', tutorId: 't2' }).meId).toBe('t1');
  });

  it('adds a tutor with a trimmed name', () => {
    const next = reducer(makeState(), { type: 'addTutor', name: ' Jo ', study: 'Info' });
    expect(next.tutors.at(-1)).toMatchObject({ name: 'Jo', study: 'Info' });
  });

  it('adds an event without leads and updates it', () => {
    let state = reducer(makeState(), { type: 'addEvent', event: { day: 2, title: 'Filmabend' } });
    expect(state.events.at(-1)).toMatchObject({ day: 2, title: 'Filmabend', leadIds: [] });
    state = reducer(state, { type: 'updateEvent', eventId: 'e1', patch: { location: 'Hörsaal 1' } });
    expect(state.events[0]).toMatchObject({ title: 'Begrüßung', location: 'Hörsaal 1' });
  });

  it('removing an event unlinks its tasks instead of deleting them', () => {
    const next = reducer(makeState(), { type: 'removeEvent', eventId: 'e1' });
    expect(next.events.map((e) => e.id)).toEqual(['e2']);
    expect(next.tasks).toHaveLength(2);
    expect(next.tasks[0].eventId).toBeUndefined();
  });

  it('toggleLead adds and removes a lead', () => {
    let state = reducer(makeState(), { type: 'toggleLead', eventId: 'e1', tutorId: 't2' });
    expect(state.events[0].leadIds).toEqual(['t1', 't2']);
    state = reducer(state, { type: 'toggleLead', eventId: 'e1', tutorId: 't1' });
    expect(state.events[0].leadIds).toEqual(['t2']);
  });

  it('task lifecycle: add, toggle, assign, remove', () => {
    let state = reducer(makeState(), { type: 'addTask', title: '  Getränke  ', eventId: 'e2' });
    const id = state.tasks.at(-1)!.id;
    expect(state.tasks.at(-1)).toMatchObject({ title: 'Getränke', eventId: 'e2', assigneeIds: [], done: false });
    state = reducer(state, { type: 'toggleTask', taskId: id });
    expect(state.tasks.at(-1)!.done).toBe(true);
    state = reducer(state, { type: 'toggleAssignee', taskId: id, tutorId: 't2' });
    expect(state.tasks.at(-1)!.assigneeIds).toEqual(['t2']);
    state = reducer(state, { type: 'removeTask', taskId: id });
    expect(state.tasks.find((t) => t.id === id)).toBeUndefined();
  });
});

describe('reducer: chat', () => {
  it('uses the selected tutor as author', () => {
    const next = reducer(makeState({ meId: 't2', role: 'tutor' }), { type: 'sendMessage', text: ' Hi ' });
    expect(next.messages[0]).toMatchObject({ text: 'Hi', authorId: 't2', authorName: 'Sam', authorIsTutor: true });
  });

  it('falls back to a local author', () => {
    const next = reducer(makeState({ role: 'ersti' }), { type: 'sendMessage', text: 'Hi' });
    expect(next.messages[0]).toMatchObject({ authorId: 'local', authorName: 'Ich', authorIsTutor: false });
    expect(reducer(next, { type: 'removeMessage', messageId: next.messages[0].id }).messages).toEqual([]);
  });
});

describe('reducer: server mode', () => {
  it('remoteLoaded merges data and clearRemote empties private lists', () => {
    let state = reducer(makeState(), { type: 'remoteLoaded', data: { erstis: [{ id: 'u9', name: 'Neu' }] } });
    expect(state.erstis).toEqual([{ id: 'u9', name: 'Neu' }]);
    expect(state.events).toHaveLength(2);
    state = reducer(state, { type: 'clearRemote' });
    expect(state).toMatchObject({ tasks: [], tickets: [], messages: [], tutors: [], erstis: [] });
    expect(state.events).toHaveLength(2);
    expect(state.announcements).toHaveLength(1);
  });

  const rec = (fields: Record<string, unknown>) => ({ collectionId: 'c', collectionName: 'x', ...fields }) as never;

  it('realtime create/update/delete for a collection', () => {
    let state = reducer(makeState(), {
      type: 'remoteEvent',
      event: { collection: 'announcements', action: 'create', record: rec({ id: 'a2', text: 'Neu', created: '2026-10-01 10:00:00.000Z' }) },
    });
    expect(state.announcements.map((a) => a.id)).toEqual(['a1', 'a2']);
    expect(state.announcements[1].createdAt).toBe(Date.parse('2026-10-01T10:00:00.000Z'));

    state = reducer(state, {
      type: 'remoteEvent',
      event: { collection: 'announcements', action: 'update', record: rec({ id: 'a1', text: 'Geändert', pinned: true }) },
    });
    expect(state.announcements[0]).toMatchObject({ id: 'a1', text: 'Geändert', pinned: true });
    expect(state.announcements).toHaveLength(2);

    state = reducer(state, {
      type: 'remoteEvent',
      event: { collection: 'announcements', action: 'delete', record: rec({ id: 'a1' }) },
    });
    expect(state.announcements.map((a) => a.id)).toEqual(['a2']);
  });

  it('keeps events ordered by sort after realtime updates', () => {
    const state = reducer(makeState(), {
      type: 'remoteEvent',
      event: { collection: 'events', action: 'create', record: rec({ id: 'e0', title: 'Frühstück', day: 0, sort: 0 }) },
    });
    expect(state.events.map((e) => e.id)).toEqual(['e0', 'e1', 'e2']);
  });

  it('realtime user events move people between tutors and erstis', () => {
    let state = reducer(makeState(), {
      type: 'remoteEvent',
      event: { collection: 'users', action: 'create', record: rec({ id: 'u1', email: 'a@b.de', role: 'ersti' }) },
    });
    expect(state.erstis).toEqual([{ id: 'u1', name: 'a@b.de' }]);

    state = reducer(state, {
      type: 'remoteEvent',
      event: { collection: 'users', action: 'update', record: rec({ id: 'u1', name: 'Uli', role: 'tutor' }) },
    });
    expect(state.erstis).toEqual([]);
    expect(state.tutors.at(-1)).toEqual({ id: 'u1', name: 'Uli' });

    state = reducer(state, { type: 'remoteEvent', event: { collection: 'users', action: 'delete', record: rec({ id: 'u1' }) } });
    expect(state.tutors.map((t) => t.id)).toEqual(['t1', 't2']);
  });
});
