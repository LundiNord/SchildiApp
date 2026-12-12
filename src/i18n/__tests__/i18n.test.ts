// This test reads the server hooks from disk, so it uses Node types (only here, not in the app)
/// <reference types="node" />

import { getLocales } from 'expo-localization';
import fs from 'fs';
import path from 'path';

import { CONTACTS, FAQ } from '@/data/info';
import { PRIVACY_SECTIONS } from '@/data/privacy';
import { DICTIONARIES, deviceLang, getLang, localeTag, resolveLang, setLang, strings } from '@/i18n';
import { de } from '@/i18n/de';
import { en } from '@/i18n/en';
import { SERVER_MESSAGES } from '@/i18n/server-messages';

/** Every leaf of a dictionary with its path, e.g. "chat.kindHint.open" */
function leaves(obj: unknown, prefix = ''): [string, unknown][] {
  if (typeof obj !== 'object' || obj === null || Array.isArray(obj)) return [[prefix, obj]];
  return Object.entries(obj).flatMap(([k, v]) => leaves(v, prefix ? `${prefix}.${k}` : k));
}

describe('dictionaries', () => {
  const deLeaves = new Map(leaves(de));
  const enLeaves = new Map(leaves(en));

  it('have the same keys in German and English', () => {
    expect([...enLeaves.keys()].sort()).toEqual([...deLeaves.keys()].sort());
  });

  it('have the same kind of entry for every key, and no empty texts', () => {
    for (const [key, deValue] of deLeaves) {
      const enValue = enLeaves.get(key);
      expect([key, typeof enValue]).toEqual([key, typeof deValue]);
      if (typeof deValue === 'function') expect([key, (enValue as () => void).length]).toEqual([key, deValue.length]);
      if (Array.isArray(deValue)) expect([key, (enValue as unknown[]).length]).toEqual([key, deValue.length]);
      if (typeof enValue === 'string') expect([key, enValue.trim().length > 0]).toEqual([key, true]);
    }
  });

  it('has six days, Monday first', () => {
    expect(de.days).toHaveLength(6);
    expect(en.days[0]).toBe('Monday');
    expect(de.days[5]).toBe('Samstag');
  });

  it('builds sentences with counts and names', () => {
    expect(de.poll.votes(1)).toBe('1 Stimme');
    expect(de.poll.votes(3)).toBe('3 Stimmen');
    expect(en.poll.votes(1)).toBe('1 vote');
    expect(en.poll.votes(0)).toBe('0 votes');
    expect(en.plan.openTasks(2)).toBe('2 open tasks');
    expect(de.plan.openTasks(1)).toBe('1 offene Aufgabe');
    expect(en.prefs.summary('no', 'vegan')).toBe('Alcohol: No · Food: Vegan');
    expect(de.prefs.summary('yes', 'all')).toBe('Alkohol: Ja · Essen: Alles');
    expect(en.offer.participants(3, 10)).toBe('Participants (3/10)');
    expect(en.offer.participants(3)).toBe('Participants (3)');
    expect(en.poll.header(undefined)).toBe('📊 Poll');
    expect(de.poll.header('Alex')).toBe('📊 Umfrage von Alex');
  });
});

describe('server messages', () => {
  // The messages the hooks really send, so a new or changed message can't miss its translation
  const hooksDir = path.join(__dirname, '../../../server/pb_hooks');
  const sent = new Set<string>();
  for (const file of fs.readdirSync(hooksDir)) {
    const source = fs.readFileSync(path.join(hooksDir, file), 'utf8');
    for (const m of source.matchAll(/(?:BadRequestError|ForbiddenError|NotFoundError|UnauthorizedError|TooManyRequestsError)\(\s*"([^"]+)"/g)) sent.add(m[1]);
    for (const m of source.matchAll(/message:\s*"([^"]+)"/g)) sent.add(m[1]);
  }

  it('lists exactly the messages of the server hooks', () => {
    expect([...SERVER_MESSAGES].sort()).toEqual([...sent].sort());
  });

  it('has an English translation for each, and German stays as is', () => {
    for (const m of SERVER_MESSAGES) {
      expect(de.serverMessages[m]).toBe(m);
      expect(en.serverMessages[m]).toBeTruthy();
      expect(en.serverMessages[m]).not.toBe(m);
    }
  });
});

describe('content in both languages', () => {
  it('has the FAQ, help contacts and privacy policy in German and English', () => {
    expect(FAQ.en).toHaveLength(FAQ.de.length);
    expect(CONTACTS.en).toHaveLength(CONTACTS.de.length);
    // Contacts keep their links, only the descriptions change
    expect(CONTACTS.en.map((c) => c.url)).toEqual(CONTACTS.de.map((c) => c.url));
    // The English policy has one extra note that the German version is binding
    expect(PRIVACY_SECTIONS.en).toHaveLength(PRIVACY_SECTIONS.de.length + 1);
    for (const section of [...PRIVACY_SECTIONS.de, ...PRIVACY_SECTIONS.en]) {
      expect(section.paragraphs.length).toBeGreaterThan(0);
    }
  });
});

describe('language choice', () => {
  afterEach(() => setLang('de'));

  it('follows the device unless a language is picked', () => {
    expect(resolveLang('system', 'en')).toBe('en');
    expect(resolveLang('system', 'de')).toBe('de');
    expect(resolveLang('de', 'en')).toBe('de');
    expect(resolveLang('en', 'de')).toBe('en');
  });

  it('uses German on German devices and English everywhere else', () => {
    expect(deviceLang()).toBe('de');
    const mock = getLocales as jest.Mock;
    mock.mockReturnValueOnce([{ languageCode: 'fr', languageTag: 'fr-FR' }]);
    expect(deviceLang()).toBe('en');
    mock.mockReturnValueOnce([{ languageCode: 'DE', languageTag: 'de-AT' }]);
    expect(deviceLang()).toBe('de');
    mock.mockReturnValueOnce([]);
    expect(deviceLang()).toBe('en');
  });

  it('switches the texts used outside of components', () => {
    expect(getLang()).toBe('de');
    expect(strings()).toBe(DICTIONARIES.de);
    expect(localeTag()).toBe('de-DE');
    setLang('en');
    expect(strings().common.back).toBe('Back');
    expect(localeTag()).toBe('en-GB');
  });
});
