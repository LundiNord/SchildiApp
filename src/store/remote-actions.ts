import type PocketBase from 'pocketbase';
import type { RecordModel } from 'pocketbase';

import { newTicketCode, type CollectionName, type RealtimeEvent } from '@/backend/remote';
import type { AuthUser, Id, OPhaseState } from '@/data/types';
import type { Action } from '@/store/ophase-store';

/**
 * Server mode: turns an app action into PocketBase requests. Returns the changed records as
 * realtime-style events so the UI updates right away; the real realtime echo is idempotent.
 */

const toggle = (ids: Id[], id: Id) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]);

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
    case 'addAnnouncement':
      return create('announcements', { text: action.text.trim(), authorName: auth?.name ?? '' });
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
        collectedBy: action.paid ? (action.collectedBy ?? '') : '',
        paidAt: action.paid ? new Date().toISOString() : '',
        checkedIn: false,
      });
    case 'setTicketPaid':
      return update('tickets', action.ticketId, {
        paid: action.paid,
        collectedBy: action.paid ? (action.collectedBy ?? '') : '',
        paidAt: action.paid ? new Date().toISOString() : '',
      });
    case 'toggleCheckIn': {
      const t = state.tickets.find((x) => x.id === action.ticketId);
      return t ? update('tickets', t.id, { checkedIn: !t.checkedIn }) : [];
    }
    case 'removeTicket':
      return remove('tickets', action.ticketId);

    // --- chat
    case 'sendMessage': {
      if (!auth) throw new Error('Bitte melde dich an, um zu schreiben.');
      return create('messages', {
        text: action.text.trim(),
        author: auth.id,
        // Must match the account name exactly (checked by the server)
        authorName: (pb.authStore.record?.name as string | undefined) ?? '',
        authorIsTutor: auth.role === 'tutor',
      });
    }
    case 'removeMessage':
      return remove('messages', action.messageId);

    // Local-only actions: tutors are managed as accounts on the server
    case 'addTutor':
    case 'removeTutor':
    case 'reset':
      throw new Error('Im Server-Modus werden Tutor:innen über Konten verwaltet.');

    default:
      return [];
  }
}
