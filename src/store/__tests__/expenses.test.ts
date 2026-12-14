import type PocketBase from 'pocketbase';

import { expenseReceiptUrl, readableCollections, toExpense } from '@/backend/remote';
import type { AuthUser, Expense } from '@/data/types';
import { expenseTotals, formatDay, parseDay, reducer, sortExpenses, todayIso } from '@/store/ophase-store';
import { runRemote, withFile } from '@/store/remote-actions';
import { makeState } from '@/test/fixtures';

const rec = (fields: Record<string, unknown>) => ({ collectionId: 'c', collectionName: 'expenses', ...fields }) as never;
const tutor: AuthUser = { id: 't1', name: 'Alex', email: 'a@x.de', role: 'tutor' };
const admin: AuthUser = { id: 'a1', name: 'Mia', email: 'm@x.de', role: 'admin' };
const ersti: AuthUser = { id: 'e1', name: 'Kim', email: 'k@x.de', role: 'ersti' };

const expense = (fields: Partial<Expense>): Expense => ({
  id: 'x',
  userId: 't1',
  payerName: 'Alex',
  title: 'Brötchen',
  amountCents: 1000,
  date: '2026-10-12',
  reimbursed: false,
  createdAt: 0,
  ...fields,
});

function fakePb() {
  const api = {
    create: jest.fn(async (data: unknown) => ({ id: 'new', collectionId: 'c', collectionName: 'expenses', data })),
    update: jest.fn(async (id: string, data: unknown) => ({ id, collectionId: 'c', collectionName: 'expenses', data })),
    delete: jest.fn(async () => true),
  };
  const pb = { collection: jest.fn(() => api) } as unknown as PocketBase;
  return { pb, api };
}

describe('toExpense', () => {
  it('maps a record and keeps only the day of the date', () => {
    expect(
      toExpense(
        rec({
          id: 'x1',
          user: 't1',
          payerName: 'Alex',
          title: 'Aufstrich',
          shop: 'Rewe',
          amountCents: 2340,
          date: '2026-10-12 12:00:00.000Z',
          event: 'e1',
          note: '',
          receipt: 'bon_abc.jpg',
          reimbursed: true,
          reimbursedAt: '2026-10-20 09:00:00.000Z',
          reimbursedByName: 'Mia',
          created: '2026-10-12 15:00:00.000Z',
        }),
      ),
    ).toEqual({
      id: 'x1',
      userId: 't1',
      payerName: 'Alex',
      title: 'Aufstrich',
      shop: 'Rewe',
      amountCents: 2340,
      date: '2026-10-12',
      eventId: 'e1',
      note: undefined,
      receipt: 'bon_abc.jpg',
      reimbursed: true,
      reimbursedAt: Date.parse('2026-10-20T09:00:00.000Z'),
      reimbursedByName: 'Mia',
      createdAt: Date.parse('2026-10-12T15:00:00.000Z'),
    });
  });

  it('keeps the payer name of a deleted account', () => {
    const e = toExpense(rec({ id: 'x', user: '', payerName: 'Alex', title: 'T', amountCents: 1, date: '2026-10-12 12:00:00.000Z' }));
    expect(e.userId).toBeUndefined();
    expect(e.payerName).toBe('Alex');
  });
});

it('loads expenses for tutors and admins only', () => {
  expect(readableCollections(tutor)).toContain('expenses');
  expect(readableCollections(admin)).toContain('expenses');
  expect(readableCollections(ersti)).not.toContain('expenses');
  expect(readableCollections()).not.toContain('expenses');
});

it('builds the receipt address with the file token', () => {
  const getURL = jest.fn(() => 'https://server/file');
  const pb = { files: { getURL } } as unknown as PocketBase;
  expect(expenseReceiptUrl(pb, { id: 'x1', receipt: 'bon.jpg' }, 'tok')).toBe('https://server/file');
  expect(getURL).toHaveBeenCalledWith({ id: 'x1', collectionName: 'expenses' }, 'bon.jpg', { token: 'tok' });
  expect(expenseReceiptUrl(pb, { id: 'x1' }, 'tok')).toBeUndefined();
});

describe('expense actions', () => {
  const input = { title: ' Brötchen ', shop: ' Rewe ', amountCents: 2340, date: '2026-10-12', eventId: 'e1', note: '' };

  it('creates an own expense at noon UTC of the day', async () => {
    const { pb, api } = fakePb();
    const events = await runRemote(pb, { type: 'saveExpense', expense: input }, makeState(), tutor);
    expect(api.create).toHaveBeenCalledWith({
      title: 'Brötchen',
      shop: 'Rewe',
      amountCents: 2340,
      date: '2026-10-12 12:00:00.000Z',
      event: 'e1',
      note: '',
      user: 't1',
    });
    expect(events[0]).toMatchObject({ collection: 'expenses', action: 'create' });
  });

  it('changes an expense without touching its payer, and can delete the receipt', async () => {
    const { pb, api } = fakePb();
    await runRemote(
      pb,
      { type: 'saveExpense', expenseId: 'x1', expense: { ...input, eventId: undefined }, removeReceipt: true },
      makeState(),
      tutor,
    );
    expect(api.update).toHaveBeenCalledWith('x1', expect.objectContaining({ event: '', receipt: null }));
    expect(api.update.mock.calls[0][1]).not.toHaveProperty('user');
  });

  it('sends a picked receipt as form data', async () => {
    const { pb, api } = fakePb();
    const receipt = { uri: 'file:///bon.jpg', name: 'bon.jpg', mimeType: 'image/jpeg' };
    await runRemote(pb, { type: 'saveExpense', expense: input, receipt }, makeState(), tutor);
    const body = api.create.mock.calls[0][0] as FormData;
    expect(body).toBeInstanceOf(FormData);
    expect(body.get('title')).toBe('Brötchen');
    expect(body.get('amountCents')).toBe('2340');
    expect(body.get('user')).toBe('t1');
  });

  it('needs a login', async () => {
    const { pb } = fakePb();
    await expect(runRemote(pb, { type: 'saveExpense', expense: input }, makeState())).rejects.toThrow();
  });

  it('marks as reimbursed and deletes', async () => {
    const { pb, api } = fakePb();
    await runRemote(pb, { type: 'setReimbursed', expenseId: 'x1', reimbursed: true }, makeState(), admin);
    expect(api.update).toHaveBeenCalledWith('x1', { reimbursed: true });
    const events = await runRemote(pb, { type: 'removeExpense', expenseId: 'x1' }, makeState(), tutor);
    expect(api.delete).toHaveBeenCalledWith('x1');
    expect(events[0]).toMatchObject({ collection: 'expenses', action: 'delete' });
  });
});

it('withFile skips empty values and appends the browser File as it is', () => {
  const blob = new Blob(['x'], { type: 'image/png' });
  const form = withFile({ a: 'b', gone: undefined, nothing: null, n: 3 }, 'receipt', {
    uri: 'blob:x',
    name: 'bon.png',
    mimeType: 'image/png',
    file: blob,
  });
  expect(form.get('a')).toBe('b');
  expect(form.get('n')).toBe('3');
  expect(form.has('gone')).toBe(false);
  expect(form.has('nothing')).toBe(false);
  expect(form.get('receipt')).toBeInstanceOf(Blob);
});

describe('expenseTotals', () => {
  it('sums all, open and reimbursed, per payer with the most open money first', () => {
    const totals = expenseTotals([
      expense({ id: '1', amountCents: 1000 }),
      expense({ id: '2', amountCents: 500, reimbursed: true }),
      expense({ id: '3', userId: 't2', payerName: 'Sam', amountCents: 3000 }),
      // A deleted account: grouped by its stored name
      expense({ id: '4', userId: undefined, payerName: 'Old', amountCents: 200 }),
    ]);
    expect(totals).toMatchObject({ totalCents: 4700, openCents: 4200, reimbursedCents: 500, openCount: 3 });
    expect(totals.perPayer).toEqual([
      { userId: 't2', name: 'Sam', count: 1, totalCents: 3000, openCents: 3000 },
      { userId: 't1', name: 'Alex', count: 2, totalCents: 1500, openCents: 1000 },
      { userId: undefined, name: 'Old', count: 1, totalCents: 200, openCents: 200 },
    ]);
  });

  it('is all zero without expenses', () => {
    expect(expenseTotals([])).toEqual({ totalCents: 0, openCents: 0, reimbursedCents: 0, openCount: 0, perPayer: [] });
  });
});

it('sorts newest day first, then newest entry', () => {
  const sorted = sortExpenses([
    expense({ id: 'a', date: '2026-10-10', createdAt: 5 }),
    expense({ id: 'b', date: '2026-10-12', createdAt: 1 }),
    expense({ id: 'c', date: '2026-10-12', createdAt: 9 }),
  ]);
  expect(sorted.map((e) => e.id)).toEqual(['c', 'b', 'a']);
});

describe('days', () => {
  const now = new Date(2026, 9, 14, 10, 0);
  it('reads German and ISO dates', () => {
    expect(parseDay('12.10.2026', now)).toBe('2026-10-12');
    expect(parseDay('1.9.2026', now)).toBe('2026-09-01');
    expect(parseDay('12.10.', now)).toBe('2026-10-12');
    expect(parseDay(' 2026-10-12 ', now)).toBe('2026-10-12');
  });
  it('rejects days that do not exist', () => {
    expect(parseDay('31.02.2026', now)).toBeUndefined();
    expect(parseDay('2026-13-01', now)).toBeUndefined();
    expect(parseDay('morgen', now)).toBeUndefined();
    expect(parseDay('', now)).toBeUndefined();
  });
  it('gives today in local time and formats a day', () => {
    expect(todayIso(now)).toBe('2026-10-14');
    expect(formatDay('2026-10-12', 'de-DE')).toBe('12.10.2026');
    expect(parseDay(formatDay('2026-01-05', 'de-DE'), now)).toBe('2026-01-05');
  });
});

it('forgets expenses on logout', () => {
  const state = reducer(makeState({ expenses: [expense({})] }), { type: 'clearRemote' });
  expect(state.expenses).toEqual([]);
});

it('applies realtime changes to expenses', () => {
  const created = reducer(makeState(), {
    type: 'remoteEvent',
    event: { collection: 'expenses', action: 'create', record: rec({ id: 'x1', title: 'T', amountCents: 5, date: '2026-10-12 12:00:00.000Z' }) },
  });
  expect(created.expenses.map((e) => e.id)).toEqual(['x1']);
  const deleted = reducer(created, { type: 'remoteEvent', event: { collection: 'expenses', action: 'delete', record: rec({ id: 'x1' }) } });
  expect(deleted.expenses).toEqual([]);
});
