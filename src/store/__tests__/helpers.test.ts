import { DICTIONARIES } from '@/i18n';
import {
  chatTitle,
  describeError,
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

describe('describeError in the app language', () => {
  const en = DICTIONARIES.en;
  const de = DICTIONARIES.de;

  it('translates messages of our server hooks', () => {
    const err = { status: 400, response: { message: 'Die Frage fehlt.', data: {} } };
    expect(describeError(err, en)).toBe('The question is missing.');
    expect(describeError(err, de)).toBe('Die Frage fehlt.');
  });

  it('keeps the reason of a 403 from our hooks, but hides PocketBase\'s generic English one', () => {
    const ours = { status: 403, response: { message: 'Hier schreiben nur Tutor:innen.', data: {} } };
    expect(describeError(ours)).toBe('Hier schreiben nur Tutor:innen.');
    expect(describeError(ours, en)).toBe('Only tutors write here.');
    const generic = { status: 403, response: { message: 'The authorized record is not allowed to perform this action.', data: {} } };
    expect(describeError(generic)).toBe('Dafür fehlen dir die Rechte.');
    expect(describeError(generic, en)).toBe("You don't have permission to do that.");
  });

  it('translates the wrong activation code, which comes as a field error', () => {
    const err = {
      status: 400,
      response: {
        message: 'Der Aktivierungscode stimmt nicht.',
        data: { activationCode: { code: 'invalid_activation_code', message: 'Der Aktivierungscode stimmt nicht.' } },
      },
    };
    expect(describeError(err, en)).toBe('The activation code is wrong.');
    expect(describeError(err, de)).toBe('Der Aktivierungscode stimmt nicht.');
    // What PocketBase really sends: it replaces the hook's field detail with a generic one
    const real = {
      status: 400,
      response: {
        message: 'Der Aktivierungscode stimmt nicht.',
        data: { activationCode: { code: 'validation_invalid_value', message: 'Invalid value.' } },
      },
    };
    expect(describeError(real)).toBe('Der Aktivierungscode stimmt nicht.');
    expect(describeError(real, en)).toBe('The activation code is wrong.');
  });

  it('explains PocketBase\'s own errors instead of showing its English text', () => {
    expect(describeError({ status: 400, response: { message: 'Failed to authenticate.', data: {} } })).toBe(
      'E-Mail-Adresse oder Passwort stimmt nicht.',
    );
    const taken = {
      status: 400,
      response: { message: 'Failed to create record.', data: { email: { code: 'validation_not_unique', message: 'Value must be unique.' } } },
    };
    expect(describeError(taken)).toBe('Diese E-Mail-Adresse wird schon verwendet.');
    expect(describeError(taken, en)).toBe('This email address is already in use.');
    const blank = {
      status: 400,
      response: {
        message: 'Failed to create record.',
        data: {
          name: { code: 'validation_required', message: 'Cannot be blank.' },
          email: { code: 'validation_required', message: 'Cannot be blank.' },
        },
      },
    };
    // The same explanation twice is shown once
    expect(describeError(blank, en)).toBe('Please fill in all required fields.');
    expect(describeError({ status: 404, response: { message: "The requested resource wasn't found.", data: {} } }, en)).toBe(
      "That doesn't exist (any more).",
    );
    expect(describeError({ status: 429, response: { message: 'Too Many Requests.', data: {} } })).toBe(
      'Zu viele Versuche. Bitte warte kurz.',
    );
  });
});

describe('formatting in English', () => {
  it('formats euros and dates for English', () => {
    expect(formatEuro(1250, 'en-GB')).toBe('€12.50');
    expect(formatDate(Date.UTC(2026, 9, 5, 12, 0), 'en-GB')).toMatch(/05\/10/);
  });

  it('names chats without a name in the app language', () => {
    const group = { id: 'g', kind: 'group' as const, name: '', memberIds: [], createdAt: 0 };
    const dm = { id: 'd', kind: 'direct' as const, name: '', memberIds: ['me', 'gone'], createdAt: 0 };
    expect(chatTitle(group, 'me', new Map(), DICTIONARIES.en)).toBe('Group');
    expect(chatTitle(dm, 'me', new Map(), DICTIONARIES.en)).toBe('Direct message');
    expect(chatTitle(dm, 'me', new Map())).toBe('Direktnachricht');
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
