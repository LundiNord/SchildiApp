import {
  describeError,
  DEVICE_ACTIONS,
  eventsForDay,
  formatDate,
  formatEuro,
  parseEuro,
  sortAnnouncements,
  todayDayIndex,
} from '@/store/ophase-store';

import { makeState } from '@/test/fixtures';

describe('parseEuro', () => {
  it.each([
    ['12', 1200],
    ['12,50', 1250],
    ['12.5', 1250],
    [' 0,99 ', 99],
    ['0', 0],
    ['19.99', 1999],
  ])('parses %p as %p cents', (input, cents) => {
    expect(parseEuro(input)).toBe(cents);
  });

  it.each(['', 'abc', '-5', '1,234', '1.2.3', '12,', ',5', '1 000'])('rejects %p', (input) => {
    expect(parseEuro(input)).toBeUndefined();
  });
});

describe('formatEuro', () => {
  // Intl output uses a non-breaking space before the euro sign
  const norm = (s: string) => s.replace(/\s/g, ' ');
  it('formats cents as German euros', () => {
    expect(norm(formatEuro(1250))).toBe('12,50 €');
    expect(norm(formatEuro(0))).toBe('0,00 €');
  });

  it('round-trips with parseEuro', () => {
    expect(parseEuro(formatEuro(1999).replace(/[^\d,]/g, ''))).toBe(1999);
  });
});

describe('formatDate', () => {
  it('returns an empty string for missing timestamps', () => {
    expect(formatDate(0)).toBe('');
  });

  it('formats a timestamp', () => {
    expect(formatDate(Date.UTC(2026, 9, 5, 12, 0))).toMatch(/05\.10\./);
  });
});

describe('sortAnnouncements', () => {
  it('puts pinned first, then newest first, without mutating the input', () => {
    const list = [
      { id: 'old', text: '', createdAt: 1 },
      { id: 'pinnedOld', text: '', createdAt: 2, pinned: true },
      { id: 'new', text: '', createdAt: 5 },
      { id: 'pinnedNew', text: '', createdAt: 4, pinned: true },
    ];
    const copy = [...list];
    expect(sortAnnouncements(list).map((a) => a.id)).toEqual(['pinnedNew', 'pinnedOld', 'new', 'old']);
    expect(list).toEqual(copy);
  });
});

describe('eventsForDay', () => {
  it('keeps only the events of that day in their order', () => {
    const { events } = makeState();
    expect(eventsForDay(events, 0).map((e) => e.id)).toEqual(['e1']);
    expect(eventsForDay(events, 5)).toEqual([]);
  });
});

describe('DEVICE_ACTIONS', () => {
  it('only lists actions that must never go to the server', () => {
    expect([...DEVICE_ACTIONS].sort()).toEqual(['clearRemote', 'hydrate', 'remoteEvent', 'remoteLoaded', 'setMe', 'setRole']);
  });
});

describe('describeError', () => {
  it('explains connection and permission errors', () => {
    expect(describeError({ status: 0 })).toBe('Keine Verbindung zum Server.');
    expect(describeError({ status: 403 })).toBe('Dafür fehlen dir die Rechte.');
  });

  it('joins field errors', () => {
    const err = { status: 400, response: { message: 'Failed', data: { email: { message: 'Ungültig.' }, name: { message: 'Fehlt.' } } } };
    expect(describeError(err)).toBe('Ungültig. Fehlt.');
  });

  it('falls back to the response message, then Error.message', () => {
    expect(describeError({ status: 400, response: { message: 'Kaputt', data: {} } })).toBe('Kaputt');
    expect(describeError(new Error('boom'))).toBe('boom');
    expect(describeError('???')).toBe('Unbekannter Fehler');
  });
});

describe('todayDayIndex', () => {
  // 2026-10-05 is a Monday
  it.each([
    [5, 0],
    [6, 1],
    [9, 4],
    [10, 5],
    [11, 0], // Sunday falls back to Monday
  ])('Oct %p maps to day %p', (date, index) => {
    expect(todayDayIndex(new Date(2026, 9, date, 12))).toBe(index);
  });
});
