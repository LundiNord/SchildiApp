import { emptyState, reducer } from '@/store/ophase-store';

import { makeState } from '@/test/fixtures';

describe('reducer', () => {
  it('starts empty until the server data arrives', () => {
    expect(Object.values(emptyState).every((list) => Array.isArray(list) && list.length === 0)).toBe(true);
  });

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

    // Admins are tutors too
    state = reducer(state, {
      type: 'remoteEvent',
      event: { collection: 'users', action: 'update', record: rec({ id: 'u1', name: 'Uli', role: 'admin' }) },
    });
    expect(state.erstis).toEqual([]);
    expect(state.tutors.at(-1)).toEqual({ id: 'u1', name: 'Uli' });

    state = reducer(state, { type: 'remoteEvent', event: { collection: 'users', action: 'delete', record: rec({ id: 'u1' }) } });
    expect(state.tutors.map((t) => t.id)).toEqual(['t1', 't2']);
  });
});
