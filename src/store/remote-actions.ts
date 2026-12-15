import type PocketBase from 'pocketbase';
import type { RecordModel } from 'pocketbase';

import { newTicketCode, type CollectionName, type RealtimeEvent } from '@/backend/remote';
import { strings } from '@/i18n';
import { isStaff, type AuthUser, type Id, type OPhaseState } from '@/data/types';
import type { Action, ReceiptFile } from '@/store/ophase-store';

/**
 * Turns an app action into PocketBase requests. Returns the changed records as
 * realtime-style events so the UI updates right away; the real realtime echo is idempotent.
 */

/**
 * Loads people this account can't see yet (e.g. just added by QR code) as realtime-style user
 * events, so their names show up. Anyone the server still hides is skipped.
 */
export async function loadPeople(pb: PocketBase, ids: Id[], state: OPhaseState): Promise<RealtimeEvent[]> {
  const known = new Set([...state.tutors, ...state.erstis].map((p) => p.id));
  const unknown = [...new Set(ids)].filter((id) => !known.has(id));
  const records = await Promise.all(unknown.map((id) => pb.collection('users').getOne(id).catch(() => undefined)));
  return records.filter((r) => !!r).map((record) => ({ collection: 'users' as const, action: 'update' as const, record }));
}

const toggle = (ids: Id[], id: Id) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]);

/**
 * A record with a file as multipart form data. On phones React Native sends a local file from its
 * URI ({ uri, name, type }); in the browser the picked File is sent as it is.
 */
export function withFile(data: Record<string, unknown>, field: string, file: ReceiptFile): FormData {
  const form = new FormData();
  for (const [key, value] of Object.entries(data)) {
    if (value !== undefined && value !== null) form.append(key, String(value));
  }
  if (file.file) form.append(field, file.file, file.name);
  else form.append(field, { uri: file.uri, name: file.name, type: file.mimeType } as unknown as Blob);
  return form;
}

/** PocketBase ignores missing keys, so "clear this field" has to be sent as an empty value. */
function clearUndefined(patch: Record<string, unknown>) {
  return Object.fromEntries(Object.entries(patch).map(([k, v]) => [k, v === undefined ? '' : v]));
}

export async function runRemote(
  pb: PocketBase,
  action: Action,
  state: OPhaseState,
  auth?: AuthUser,
): Promise<RealtimeEvent[]> {
  const created = (collection: CollectionName, record: RecordModel): RealtimeEvent[] => [
    { collection, action: 'create', record },
  ];
  const updated = (collection: CollectionName, record: RecordModel): RealtimeEvent[] => [
    { collection, action: 'update', record },
  ];
  const remove = async (collection: CollectionName, id: Id): Promise<RealtimeEvent[]> => {
    await pb.collection(collection).delete(id);
    return [{ collection, action: 'delete', record: { id, collectionId: '', collectionName: collection } }];
  };
  const update = async (collection: CollectionName, id: Id, data: Record<string, unknown>) =>
    updated(collection, await pb.collection(collection).update(id, data));
  const create = async (collection: CollectionName, data: Record<string, unknown>) =>
    created(collection, await pb.collection(collection).create(data));

  switch (action.type) {
    // --- week plan
    case 'addEvent':
      return create('events', { ...clearUndefined(action.event), sort: Date.now() });
    case 'updateEvent': {
      const { leadIds, ...rest } = action.patch;
      return update('events', action.eventId, {
        ...clearUndefined(rest),
        ...(leadIds ? { leads: leadIds } : {}),
      });
    }
    case 'removeEvent':
      return remove('events', action.eventId);
    case 'toggleLead': {
      const event = state.events.find((e) => e.id === action.eventId);
      if (!event) return [];
      return update('events', event.id, { leads: toggle(event.leadIds, action.tutorId) });
    }

    // --- tasks
    case 'addTask':
      return create('tasks', {
        title: action.title.trim(),
        event: action.eventId ?? '',
        assignees: action.assigneeIds ?? [],
        done: false,
      });
    case 'toggleTask': {
      const task = state.tasks.find((t) => t.id === action.taskId);
      return task ? update('tasks', task.id, { done: !task.done }) : [];
    }
    case 'toggleAssignee': {
      const task = state.tasks.find((t) => t.id === action.taskId);
      return task ? update('tasks', task.id, { assignees: toggle(task.assigneeIds, action.tutorId) }) : [];
    }
    case 'removeTask':
      return remove('tasks', action.taskId);

    // --- announcements
    case 'addAnnouncement': {
      const posted = await create('announcements', {
        text: action.text.trim(),
        textEn: action.textEn?.trim() ?? '',
        authorName: auth?.name ?? '',
      });
      if (!action.poll) return posted;
      if (!auth) throw new Error(strings().errors.loginFirst);
      try {
        const poll = await create('polls', {
          announcement: posted[0].record.id,
          question: action.poll.question.trim(),
          options: action.poll.options.map((o) => o.trim()).filter(Boolean),
          createdBy: auth.id,
        });
        return [...posted, ...poll];
      } catch (err) {
        // No half post: without its poll the news post goes again
        await pb.collection('announcements').delete(posted[0].record.id).catch(() => {});
        throw err;
      }
    }
    case 'togglePin': {
      const a = state.announcements.find((x) => x.id === action.announcementId);
      return a ? update('announcements', a.id, { pinned: !a.pinned }) : [];
    }
    case 'removeAnnouncement':
      return remove('announcements', action.announcementId);

    // --- tickets
    case 'addOffer':
      return create('ticket_offers', {
        title: action.offer.title,
        priceCents: action.offer.priceCents,
        event: action.offer.eventId ?? '',
        capacity: action.offer.capacity ?? 0,
      });
    case 'updateOffer': {
      const { eventId, capacity, ...rest } = action.patch;
      return update('ticket_offers', action.offerId, {
        ...rest,
        ...('capacity' in action.patch ? { capacity: capacity ?? 0 } : {}),
        ...('eventId' in action.patch ? { event: eventId ?? '' } : {}),
      });
    }
    case 'removeOffer':
      return remove('ticket_offers', action.offerId);
    case 'addTicket':
      return create('tickets', {
        offer: action.offerId,
        user: action.userId ?? '',
        holderName: action.holderName.trim(),
        code: newTicketCode(),
        paid: action.paid,
        method: action.paid ? (action.method ?? 'cash') : '',
        collectedBy: action.paid ? (action.collectedBy ?? '') : '',
        paidAt: action.paid ? new Date().toISOString() : '',
        checkedIn: !!action.checkedIn,
      });
    case 'setTicketPaid':
      return update('tickets', action.ticketId, {
        paid: action.paid,
        method: action.paid ? (action.method ?? 'cash') : '',
        collectedBy: action.paid ? (action.collectedBy ?? '') : '',
        paidAt: action.paid ? new Date().toISOString() : '',
      });
    case 'toggleCheckIn': {
      const t = state.tickets.find((x) => x.id === action.ticketId);
      return t ? update('tickets', t.id, { checkedIn: !t.checkedIn }) : [];
    }
    case 'setCheckIn':
      return update('tickets', action.ticketId, { checkedIn: action.checkedIn });
    case 'removeTicket':
      return remove('tickets', action.ticketId);
    case 'requestPaypalTicket':
      return created(
        'tickets',
        await pb.send<RecordModel>('/api/schildi/tickets/paypal', { method: 'POST', body: { offer: action.offerId } }),
      );

    // --- chat
    case 'sendMessage': {
      if (!auth) throw new Error(strings().errors.loginToWrite);
      return create('messages', {
        chat: action.chatId,
        text: action.text.trim(),
        author: auth.id,
        // Must match the account name exactly (checked by the server)
        authorName: (pb.authStore.record?.name as string | undefined) ?? '',
        authorIsTutor: isStaff(auth.role),
      });
    }
    case 'removeMessage':
      return remove('messages', action.messageId);
    case 'toggleReaction': {
      if (!auth) throw new Error(strings().errors.loginFirst);
      const mine = state.reactions.find((r) => r.messageId === action.messageId && r.key === action.key && r.userId === auth.id);
      // The server sets the name and checks that you can see the chat
      return mine ? remove('reactions', mine.id) : create('reactions', { message: action.messageId, key: action.key, user: auth.id });
    }
    case 'createGroup': {
      if (!auth) throw new Error(strings().errors.loginFirst);
      const members = [auth.id, ...action.memberIds.filter((id) => id !== auth.id)];
      const events = await create('chats', {
        kind: 'group',
        name: action.name.trim(),
        members,
        createdBy: auth.id,
        ...(action.qrCodes && Object.keys(action.qrCodes).length ? { qrCodes: action.qrCodes } : {}),
      });
      return [...events, ...(await loadPeople(pb, members, state))];
    }
    case 'updateGroup': {
      const data: Record<string, unknown> = {};
      if (action.name !== undefined) data.name = action.name.trim();
      if (action.memberIds) data.members = auth ? [auth.id, ...action.memberIds.filter((id) => id !== auth.id)] : action.memberIds;
      if (action.qrCodes && Object.keys(action.qrCodes).length) data.qrCodes = action.qrCodes;
      const events = await update('chats', action.chatId, data);
      return [...events, ...(action.memberIds ? await loadPeople(pb, action.memberIds, state) : [])];
    }
    case 'leaveChat': {
      const chat = state.chats.find((c) => c.id === action.chatId);
      if (!chat || !auth) return [];
      await pb.collection('chats').update(chat.id, { members: chat.memberIds.filter((id) => id !== auth.id) });
      // We can't see the group anymore, so drop it here (the server sends no event for it)
      return [{ collection: 'chats', action: 'delete', record: { id: chat.id, collectionId: '', collectionName: 'chats' } }];
    }
    case 'deleteChat':
      return remove('chats', action.chatId);

    // --- polls
    case 'createPoll': {
      if (!auth) throw new Error(strings().errors.loginFirst);
      // Totals start at zero on the server, whatever is sent
      return create('polls', {
        chat: action.chatId,
        question: action.question.trim(),
        options: action.options.map((o) => o.trim()).filter(Boolean),
        createdBy: auth.id,
      });
    }
    case 'vote': {
      if (!auth) throw new Error(strings().errors.loginToVote);
      const mine = state.pollVotes.find((v) => v.pollId === action.pollId);
      if (mine) return mine.option === action.option ? [] : update('poll_votes', mine.id, { option: action.option });
      return create('poll_votes', { poll: action.pollId, user: auth.id, option: action.option });
    }
    case 'retractVote': {
      const mine = state.pollVotes.find((v) => v.pollId === action.pollId);
      return mine ? remove('poll_votes', mine.id) : [];
    }
    case 'closePoll':
      return update('polls', action.pollId, { closed: true });
    case 'removePoll':
      return remove('polls', action.pollId);

    // --- preferences and accounts
    case 'savePreferences': {
      if (!auth) throw new Error(strings().errors.loginFirst);
      const data = { alcohol: action.alcohol, diet: action.diet, note: action.note.trim() };
      const mine = state.preferences.find((p) => p.userId === auth.id);
      return mine ? update('preferences', mine.id, data) : create('preferences', { ...data, user: auth.id });
    }
    case 'deleteUser':
      return remove('users', action.userId);

    // --- expenses ("Auslagen"); the server writes payer name and who reimbursed when
    case 'saveExpense': {
      if (!auth) throw new Error(strings().errors.loginFirst);
      const e = action.expense;
      const data: Record<string, unknown> = {
        title: e.title.trim(),
        shop: e.shop?.trim() ?? '',
        amountCents: e.amountCents,
        // Noon UTC, so it's the same day in every time zone
        date: `${e.date} 12:00:00.000Z`,
        event: e.eventId ?? '',
        note: e.note?.trim() ?? '',
        ...(action.expenseId ? {} : { user: auth.id }),
        ...(action.removeReceipt && !action.receipt ? { receipt: null } : {}),
      };
      const body = action.receipt ? withFile(data, 'receipt', action.receipt) : data;
      const record = action.expenseId
        ? await pb.collection('expenses').update(action.expenseId, body)
        : await pb.collection('expenses').create(body);
      return action.expenseId ? updated('expenses', record) : created('expenses', record);
    }
    case 'removeExpense':
      return remove('expenses', action.expenseId);
    case 'setReimbursed':
      return update('expenses', action.expenseId, { reimbursed: action.reimbursed });

    default:
      return [];
  }
}
