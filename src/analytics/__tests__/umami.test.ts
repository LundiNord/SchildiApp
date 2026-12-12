import { umamiScriptUrl } from '@/analytics/umami';

describe('umamiScriptUrl', () => {
  it('adds /script.js to a server URL and keeps a script URL', () => {
    expect(umamiScriptUrl('https://stats.example.org')).toBe('https://stats.example.org/script.js');
    expect(umamiScriptUrl('https://stats.example.org/')).toBe('https://stats.example.org/script.js');
    expect(umamiScriptUrl('https://stats.example.org/u/track.js')).toBe('https://stats.example.org/u/track.js');
    expect(umamiScriptUrl(' ')).toBeUndefined();
    expect(umamiScriptUrl(undefined)).toBeUndefined();
  });
});

describe('privacy policy and Umami', () => {
  const env = { ...process.env };
  afterEach(() => {
    process.env = { ...env };
  });

  const load = () => {
    let sections: typeof import('@/data/privacy').PRIVACY_SECTIONS | undefined;
    jest.isolateModules(() => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports -- fresh module per test env
      sections = require('@/data/privacy').PRIVACY_SECTIONS;
    });
    return sections!;
  };

  it('does not mention Umami without both variables', () => {
    process.env.EXPO_PUBLIC_UMAMI_URL = 'https://stats.example.org';
    delete process.env.EXPO_PUBLIC_UMAMI_WEBSITE_ID;
    const sections = load();
    for (const lang of ['de', 'en'] as const) {
      expect(JSON.stringify(sections[lang])).not.toMatch(/umami/i);
    }
  });

  it('describes Umami on the configured server in German and English', () => {
    process.env.EXPO_PUBLIC_UMAMI_URL = 'https://stats.example.org/';
    process.env.EXPO_PUBLIC_UMAMI_WEBSITE_ID = 'abc-123';
    const sections = load();
    for (const lang of ['de', 'en'] as const) {
      const umami = sections[lang].find((s) => s.title.startsWith('3a.'));
      expect(umami?.title).toMatch(/Umami/);
      expect(umami?.paragraphs.join(' ')).toContain('stats.example.org');
      expect(sections[lang].find((s) => s.title.startsWith('2.'))?.paragraphs[0]).toContain('3a');
    }
    expect(sections.en).toHaveLength(sections.de.length + 1);
  });
});

describe('native screen views', () => {
  const { umamiSendUrl, screenName, screenViewPayload } = jest.requireActual('@/analytics/umami');

  it('sends to /api/send next to the script', () => {
    expect(umamiSendUrl('https://stats.example.org/script.js')).toBe('https://stats.example.org/api/send');
    expect(umamiSendUrl('https://example.org/umami/track.js')).toBe('https://example.org/umami/api/send');
  });

  it('counts route patterns, never ids', () => {
    expect(screenName(['chat', '[id]'])).toBe('/chat/[id]');
    expect(screenName(['ersti', '(tabs)', 'plan'])).toBe('/ersti/plan');
    expect(screenName([])).toBe('/');
  });

  it('builds a page view for the website', () => {
    const body = screenViewPayload('abc', '/chat/[id]', { language: 'de-DE', size: '400x800' });
    expect(body.type).toBe('event');
    expect(body.payload).toMatchObject({ website: 'abc', url: '/chat/[id]', language: 'de-DE', screen: '400x800' });
  });
});
