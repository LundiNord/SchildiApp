import type PocketBase from 'pocketbase';

import type { AuthUser } from '@/data/types';
import { runRemote } from '@/store/remote-actions';
import { makeState } from '@/test/fixtures';

function fakePb(authName = 'Alex') {
  const api = {
    create: jest.fn(async (data: Record<string, unknown>) => ({ id: 'new', collectionId: 'c', collectionName: 'x', ...data })),
    update: jest.fn(async (id: string, data: Record<string, unknown>) => ({ id, collectionId: 'c', collectionName: 'x', ...data })),
    delete: jest.fn(async () => true),
    getOne: jest.fn(async (id: string) => {
      if (id === 'hidden') throw new Error('404');
      return { id, collectionId: 'c', collectionName: 'users', name: `Name ${id}`, role: 'ersti' };
    }),
  };
  const collection = jest.fn(() => api);
  const pb = { collection, authStore: { record: { name: authName } } } as unknown as PocketBase;
  return { pb, api, collection };
}

const tutor: AuthUser = { id: 'u1', name: 'Alex', email: 'a@x.de', role: 'tutor' };

describe('runRemote', () => {
  it('creates an event, sending cleared fields as empty strings', async () => {
    const { pb, api, collection } = fakePb();
    jest.spyOn(Date, 'now').mockReturnValue(42);
    const events = await runRemote(pb, { type: 'addEvent', event: { day: 1, title: 'X', location: undefined } }, makeState());
    expect(collection).toHaveBeenCalledWith('events');
    expect(api.create).toHaveBeenCalledWith({ day: 1, title: 'X', location: '', sort: 42 });
    expect(events).toEqual([{ collection: 'events', action: 'create', record: expect.objectContaining({ id: 'new' }) }]);
    jest.restoreAllMocks();
  });

  it('maps leadIds to the leads relation on update', async () => {
    const { pb, api } = fakePb();
    await runRemote(pb, { type: 'updateEvent', eventId: 'e1', patch: { notes: undefined, leadIds: ['t2'] } }, makeState());
    expect(api.update).toHaveBeenCalledWith('e1', { notes: '', leads: ['t2'] });
  });

  it('toggles based on the current state', async () => {
    const { pb, api } = fakePb();
    const state = makeState();
    await runRemote(pb, { type: 'toggleLead', eventId: 'e1', tutorId: 't1' }, state);
    expect(api.update).toHaveBeenLastCalledWith('e1', { leads: [] });
    await runRemote(pb, { type: 'toggleTask', taskId: 'k2' }, state);
    expect(api.update).toHaveBeenLastCalledWith('k2', { done: false });
    await runRemote(pb, { type: 'toggleAssignee', taskId: 'k1', tutorId: 't2' }, state);
    expect(api.update).toHaveBeenLastCalledWith('k1', { assignees: ['t1', 't2'] });
    await runRemote(pb, { type: 'togglePin', announcementId: 'a1' }, state);
    expect(api.update).toHaveBeenLastCalledWith('a1', { pinned: true });
    await runRemote(pb, { type: 'toggleCheckIn', ticketId: 'x1' }, state);
    expect(api.update).toHaveBeenLastCalledWith('x1', { checkedIn: true });
  });

  it('checks a ticket in with an explicit value, whatever the state says', async () => {
    const { pb, api } = fakePb();
    // x1 is not checked in in the state; a second scan must still not check it out
    await runRemote(pb, { type: 'setCheckIn', ticketId: 'x1', checkedIn: true }, makeState());
    await runRemote(pb, { type: 'setCheckIn', ticketId: 'x1', checkedIn: true }, makeState());
    expect(api.update.mock.calls).toEqual([
      ['x1', { checkedIn: true }],
      ['x1', { checkedIn: true }],
    ]);
  });

  it('does nothing when toggling an unknown record', async () => {
    const { pb, api } = fakePb();
    expect(await runRemote(pb, { type: 'toggleTask', taskId: 'missing' }, makeState())).toEqual([]);
    expect(await runRemote(pb, { type: 'toggleLead', eventId: 'missing', tutorId: 't1' }, makeState())).toEqual([]);
    expect(api.update).not.toHaveBeenCalled();
  });

  it('deletes and reports a delete event', async () => {
    const { pb, api } = fakePb();
    const events = await runRemote(pb, { type: 'removeTask', taskId: 'k1' }, makeState());
    expect(api.delete).toHaveBeenCalledWith('k1');
    expect(events).toEqual([{ collection: 'tasks', action: 'delete', record: expect.objectContaining({ id: 'k1' }) }]);
  });

  it('creates a task with defaults', async () => {
    const { pb, api } = fakePb();
    await runRemote(pb, { type: 'addTask', title: '  Kaufen ' }, makeState());
    expect(api.create).toHaveBeenCalledWith({ title: 'Kaufen', event: '', assignees: [], done: false });
  });

  it('stamps the author name on announcements', async () => {
    const { pb, api } = fakePb();
    await runRemote(pb, { type: 'addAnnouncement', text: ' Hi ' }, makeState(), tutor);
    expect(api.create).toHaveBeenCalledWith({ text: 'Hi', textEn: '', authorName: 'Alex' });
  });

  it('sends the English text of an announcement, trimmed', async () => {
    const { pb, api } = fakePb();
    await runRemote(pb, { type: 'addAnnouncement', text: 'Hallo', textEn: ' Hello ' }, makeState(), tutor);
    expect(api.create).toHaveBeenCalledWith({ text: 'Hallo', textEn: 'Hello', authorName: 'Alex' });
  });

  it('only sends offer fields that are in the patch', async () => {
    const { pb, api } = fakePb();
    await runRemote(pb, { type: 'updateOffer', offerId: 'o1', patch: { title: 'Neu' } }, makeState());
    expect(api.update).toHaveBeenLastCalledWith('o1', { title: 'Neu' });
    await runRemote(pb, { type: 'updateOffer', offerId: 'o1', patch: { capacity: undefined, eventId: undefined } }, makeState());
    expect(api.update).toHaveBeenLastCalledWith('o1', { capacity: 0, event: '' });
  });

  it('creates a paid ticket with a server-length code', async () => {
    const { pb, api } = fakePb();
    await runRemote(pb, { type: 'addTicket', offerId: 'o1', holderName: ' Kim ', paid: true, collectedBy: 'u1' }, makeState());
    const data = api.create.mock.calls[0][0];
    expect(data).toMatchObject({ offer: 'o1', user: '', holderName: 'Kim', paid: true, method: 'cash', collectedBy: 'u1', checkedIn: false });
    expect(data.code).toHaveLength(10);
    expect(Number.isNaN(Date.parse(data.paidAt as string))).toBe(false);
  });

  it('clears payment info when a ticket is marked unpaid', async () => {
    const { pb, api } = fakePb();
    await runRemote(pb, { type: 'setTicketPaid', ticketId: 'x1', paid: false, collectedBy: 'u1' }, makeState());
    expect(api.update).toHaveBeenCalledWith('x1', { paid: false, method: '', collectedBy: '', paidAt: '' });
  });

  it('records card payments', async () => {
    const { pb, api } = fakePb();
    await runRemote(pb, { type: 'setTicketPaid', ticketId: 'x1', paid: true, method: 'card', collectedBy: 'u1' }, makeState());
    expect(api.update).toHaveBeenCalledWith('x1', expect.objectContaining({ paid: true, method: 'card', collectedBy: 'u1' }));
    await runRemote(pb, { type: 'addTicket', offerId: 'o1', holderName: 'Kim', paid: false, method: 'card' }, makeState());
    expect(api.create.mock.calls[0][0]).toMatchObject({ paid: false, method: '' });
  });

  it('asks the server for a PayPal reservation, which makes the ticket and its code', async () => {
    const { pb } = fakePb();
    const record = { id: 't9', collectionId: 'c', collectionName: 'tickets', code: 'ABCDEFGHJK', paypal: true };
    const send = jest.fn(async () => record);
    (pb as unknown as { send: typeof send }).send = send;
    const events = await runRemote(pb, { type: 'requestPaypalTicket', offerId: 'o1' }, makeState());
    expect(send).toHaveBeenCalledWith('/api/schildi/tickets/paypal', { method: 'POST', body: { offer: 'o1' } });
    expect(events).toEqual([{ collection: 'tickets', action: 'create', record }]);
  });

  it('tickets sold at the door can start checked in', async () => {
    const { pb, api } = fakePb();
    await runRemote(pb, { type: 'addTicket', offerId: 'o1', holderName: 'Kim', paid: true, method: 'card', checkedIn: true }, makeState());
    expect(api.create.mock.calls[0][0]).toMatchObject({ paid: true, method: 'card', checkedIn: true });
  });

  it('sends chat messages with the account name and role', async () => {
    const { pb, api } = fakePb('Alex Server');
    await runRemote(pb, { type: 'sendMessage', chatId: 'c-all', text: ' Moin ' }, makeState(), tutor);
    expect(api.create).toHaveBeenCalledWith({ chat: 'c-all', text: 'Moin', author: 'u1', authorName: 'Alex Server', authorIsTutor: true });
  });

  it('gives admins the tutor badge in chat, but not erstis', async () => {
    const { pb, api } = fakePb('Ada');
    await runRemote(pb, { type: 'sendMessage', chatId: 'c-all', text: 'x' }, makeState(), { ...tutor, role: 'admin' });
    expect(api.create).toHaveBeenLastCalledWith(expect.objectContaining({ authorIsTutor: true }));
    await runRemote(pb, { type: 'sendMessage', chatId: 'c-all', text: 'x' }, makeState(), { ...tutor, role: 'ersti' });
    expect(api.create).toHaveBeenLastCalledWith(expect.objectContaining({ authorIsTutor: false }));
  });

  it('creates a group with yourself as member and creator', async () => {
    const { pb, api, collection } = fakePb();
    await runRemote(pb, { type: 'createGroup', name: ' Gruppe 7 ', memberIds: ['u2', 'u1', 'u3'] }, makeState(), tutor);
    expect(collection).toHaveBeenCalledWith('chats');
    expect(api.create).toHaveBeenCalledWith({ kind: 'group', name: 'Gruppe 7', members: ['u1', 'u2', 'u3'], createdBy: 'u1' });
  });

  it('sends scanned QR codes as proof and loads the names of new members', async () => {
    const { pb, api } = fakePb();
    const state = makeState({ erstis: [{ id: 'u1', name: 'Alex' }] });
    const events = await runRemote(
      pb,
      { type: 'createGroup', name: 'G', memberIds: ['t1', 'u5', 'hidden'], qrCodes: { u5: 'SECRET' } },
      state,
      tutor,
    );
    expect(api.create).toHaveBeenCalledWith(expect.objectContaining({ qrCodes: { u5: 'SECRET' } }));
    // t1 is a known tutor, u1 is yourself, hidden stays hidden: only u5 is loaded
    expect(api.getOne).toHaveBeenCalledTimes(2);
    expect(events.filter((e) => e.collection === 'users').map((e) => e.record.id)).toEqual(['u5']);
  });

  it('updates only what changed in a group and keeps yourself in it', async () => {
    const { pb, api } = fakePb();
    await runRemote(pb, { type: 'updateGroup', chatId: 'g1', name: ' Neu ' }, makeState(), tutor);
    expect(api.update).toHaveBeenLastCalledWith('g1', { name: 'Neu' });
    await runRemote(pb, { type: 'updateGroup', chatId: 'g1', memberIds: ['u3'], qrCodes: {} }, makeState(), tutor);
    expect(api.update).toHaveBeenLastCalledWith('g1', { members: ['u1', 'u3'] });
    await runRemote(pb, { type: 'updateGroup', chatId: 'g1', memberIds: ['u3'], qrCodes: { u3: 'X' } }, makeState(), tutor);
    expect(api.update).toHaveBeenLastCalledWith('g1', { members: ['u1', 'u3'], qrCodes: { u3: 'X' } });
  });

  it('leaving a group removes you and drops the group locally', async () => {
    const { pb, api } = fakePb();
    const events = await runRemote(pb, { type: 'leaveChat', chatId: 'g1' }, makeState(), { ...tutor, id: 'u2' });
    expect(api.update).toHaveBeenCalledWith('g1', { members: ['u1'] });
    expect(events).toEqual([{ collection: 'chats', action: 'delete', record: expect.objectContaining({ id: 'g1' }) }]);
  });

  it('deletes a group', async () => {
    const { pb, api } = fakePb();
    await runRemote(pb, { type: 'deleteChat', chatId: 'g1' }, makeState(), tutor);
    expect(api.delete).toHaveBeenCalledWith('g1');
  });

  it('refuses to send chat messages when logged out', async () => {
    const { pb } = fakePb();
    await expect(runRemote(pb, { type: 'sendMessage', chatId: 'c-all', text: 'x' }, makeState())).rejects.toThrow('melde dich an');
  });
});
