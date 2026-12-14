import type PocketBase from 'pocketbase';

import { pollReady } from '@/components/poll-fields';
import { toPoll } from '@/backend/remote';
import type { AuthUser, Poll } from '@/data/types';
import { chatTimeline, reducer } from '@/store/ophase-store';
import { runRemote } from '@/store/remote-actions';
import { makeState } from '@/test/fixtures';

const tutor: AuthUser = { id: 't1', name: 'Alex', email: 'a@x.de', role: 'tutor' };
const rec = (fields: Record<string, unknown>) => ({ collectionId: 'c', collectionName: 'x', ...fields }) as never;

const poll = (fields: Partial<Poll>): Poll => ({
  id: 'p',
  chatId: '',
  question: 'Pizza oder Döner?',
  options: ['Pizza', 'Döner'],
  counts: [0, 0],
  voters: 0,
  closed: false,
  createdAt: 0,
  ...fields,
});

function fakePb({ failPoll = false } = {}) {
  const create = jest.fn(async (data: Record<string, unknown>) => {
    if (failPoll && 'question' in data) throw new Error('Die Frage fehlt.');
    return { id: 'question' in data ? 'poll1' : 'ann1', collectionId: 'c', collectionName: 'x', ...data };
  });
  const del = jest.fn(async () => true);
  const collection = jest.fn(() => ({ create, delete: del }));
  return { pb: { collection } as unknown as PocketBase, create, del, collection };
}

it('maps a news poll without a chat', () => {
  const p = toPoll(rec({ id: 'p1', chat: '', announcement: 'a1', question: 'Q', options: ['A', 'B'], counts: [1, 2], voters: 3 }));
  expect(p).toMatchObject({ id: 'p1', chatId: '', announcementId: 'a1', counts: [1, 2], voters: 3 });
  expect(toPoll(rec({ id: 'p2', chat: 'c1', question: 'Q', options: [] })).announcementId).toBeUndefined();
});

describe('posting news with a poll', () => {
  it('posts the news, then the poll under it', async () => {
    const { pb, create } = fakePb();
    const events = await runRemote(
      pb,
      { type: 'addAnnouncement', text: ' Grillen? ', poll: { question: ' Wann? ', options: [' Fr ', '', 'Sa'] } },
      makeState(),
      tutor,
    );
    expect(create).toHaveBeenNthCalledWith(1, { text: 'Grillen?', textEn: '', authorName: 'Alex' });
    expect(create).toHaveBeenNthCalledWith(2, { announcement: 'ann1', question: 'Wann?', options: ['Fr', 'Sa'], createdBy: 't1' });
    expect(events.map((e) => [e.collection, e.record.id])).toEqual([
      ['announcements', 'ann1'],
      ['polls', 'poll1'],
    ]);
  });

  it('takes the news post back if the poll fails', async () => {
    const { pb, del, collection } = fakePb({ failPoll: true });
    await expect(
      runRemote(pb, { type: 'addAnnouncement', text: 'X', poll: { question: 'Q', options: ['A', 'B'] } }, makeState(), tutor),
    ).rejects.toThrow('Die Frage fehlt.');
    expect(collection).toHaveBeenLastCalledWith('announcements');
    expect(del).toHaveBeenCalledWith('ann1');
  });

  it('posts plain news as before', async () => {
    const { pb, create } = fakePb();
    const events = await runRemote(pb, { type: 'addAnnouncement', text: 'Hallo' }, makeState(), tutor);
    expect(create).toHaveBeenCalledTimes(1);
    expect(events).toHaveLength(1);
  });
});

it('drops the poll and own vote when its news post is deleted', () => {
  const state = makeState({
    polls: [poll({ id: 'p1', announcementId: 'a1' }), poll({ id: 'p2', chatId: 'c-all' })],
    pollVotes: [
      { id: 'v1', pollId: 'p1', option: 0 },
      { id: 'v2', pollId: 'p2', option: 1 },
    ],
  });
  const next = reducer(state, { type: 'remoteEvent', event: { collection: 'announcements', action: 'delete', record: rec({ id: 'a1' }) } });
  expect(next.announcements).toEqual([]);
  expect(next.polls.map((p) => p.id)).toEqual(['p2']);
  expect(next.pollVotes.map((v) => v.id)).toEqual(['v2']);
});

it('keeps news polls out of chat timelines', () => {
  const items = chatTimeline([], [poll({ id: 'p1', announcementId: 'a1' }), poll({ id: 'p2', chatId: 'c-all' })], 'c-all');
  expect(items.map((i) => i.item.id)).toEqual(['p2']);
});

it('checks a poll draft', () => {
  expect(pollReady({ question: ' Q ', options: [' A ', '', 'B'] })).toEqual({ question: 'Q', options: ['A', 'B'], valid: true });
  expect(pollReady({ question: 'Q', options: ['A', ' '] }).valid).toBe(false);
  expect(pollReady({ question: ' ', options: ['A', 'B'] }).valid).toBe(false);
});
