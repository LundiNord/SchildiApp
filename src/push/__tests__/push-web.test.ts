import type PocketBase from 'pocketbase';

import { disablePush, enablePush, keyBytes, pushStatus, updatePush } from '@/push/push.web';

/**
 * Web push as the browser runs it (push.web.ts): a fake browser (service worker, PushManager,
 * Notification) and a fake server with the key route and the push_subscriptions collection.
 */

jest.mock('expo-constants', () => ({ __esModule: true, default: { expoConfig: { experiments: { baseUrl: '/SchildiApp/' } } } }));

const KEY = 'BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U';
const OLD_KEY = 'AQIDBA';

type Sub = {
  endpoint: string;
  options: { applicationServerKey: ArrayBuffer | null };
  toJSON: () => { keys: { p256dh: string; auth: string } };
  unsubscribe: jest.Mock;
};

const browser = {
  permission: 'default' as NotificationPermission,
  answer: 'granted' as NotificationPermission,
  sub: null as Sub | null,
  registered: [] as { url: string; scope: string }[],
  nextEndpoint: 1,
};

function makeSub(key: Uint8Array): Sub {
  const sub: Sub = {
    endpoint: `https://fcm.googleapis.com/fcm/send/browser${browser.nextEndpoint++}`,
    options: { applicationServerKey: key.buffer.slice(0) as ArrayBuffer },
    toJSON: () => ({ keys: { p256dh: 'P256', auth: 'AUTH' } }),
    unsubscribe: jest.fn(async () => {
      if (browser.sub === sub) browser.sub = null;
      return true;
    }),
  };
  return sub;
}

const pushManager = {
  getSubscription: jest.fn(async () => browser.sub),
  subscribe: jest.fn(async ({ applicationServerKey }: { applicationServerKey: Uint8Array }) => (browser.sub = makeSub(applicationServerKey))),
};
const registration = { pushManager };

function installBrowser({ ios = false, standalone = false } = {}) {
  const g = globalThis as Record<string, unknown>;
  g.window = g;
  g.PushManager = function PushManager() {};
  g.Notification = {
    get permission() {
      return browser.permission;
    },
    requestPermission: jest.fn(async () => (browser.permission = browser.answer)),
  };
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: {
      userAgent: ios ? 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)' : 'Mozilla/5.0 (X11; Linux x86_64) Chrome/140',
      platform: ios ? 'iPhone' : 'Linux x86_64',
      maxTouchPoints: ios ? 5 : 0,
      standalone,
      serviceWorker: {
        register: jest.fn(async (url: string, { scope }: { scope: string }) => {
          browser.registered.push({ url, scope });
          return registration;
        }),
        getRegistration: jest.fn(async () => (browser.registered.length ? registration : undefined)),
        ready: Promise.resolve(registration),
      },
    },
  });
}

/** A browser without web push (old Safari tab, Firefox private window, ...) */
function removePush({ ios = false, standalone = false } = {}) {
  const g = globalThis as Record<string, unknown>;
  delete g.PushManager;
  g.window = g;
  g.matchMedia = () => ({ matches: standalone });
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: {
      userAgent: ios ? 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)' : 'Mozilla/5.0 (X11; Linux x86_64) Firefox/140',
      platform: ios ? 'iPhone' : 'Linux x86_64',
      maxTouchPoints: ios ? 5 : 0,
    },
  });
}

type Row = { id: string; user: string; endpoint: string; [k: string]: unknown };

function fakePb({ key = KEY, loggedIn = true } = {}) {
  const rows: Row[] = [];
  let next = 1;
  const pb = {
    rows,
    authStore: { record: loggedIn ? { id: 'u1' } : null },
    send: jest.fn(async () => ({ publicKey: key })),
    filter: (_: string, p: { endpoint: string }) => p.endpoint,
    collection: () => ({
      getList: async (_a: number, _b: number, { filter }: { filter: string }) => ({ items: rows.filter((r) => r.endpoint === filter) }),
      create: jest.fn(async (body: Omit<Row, 'id'>) => {
        rows.push({ ...body, id: String(next++) } as Row);
      }),
      update: jest.fn(async (id: string, body: object) => Object.assign(rows.find((r) => r.id === id)!, body)),
      delete: jest.fn(async (id: string) => {
        rows.splice(
          rows.findIndex((r) => r.id === id),
          1,
        );
      }),
    }),
  };
  return pb as typeof pb & PocketBase;
}

const SETTINGS = { lang: 'de' as const, alle: false, events: true, news: true, live: true };

beforeEach(() => {
  browser.permission = 'default';
  browser.answer = 'granted';
  browser.sub = null;
  browser.registered = [];
  jest.clearAllMocks();
  installBrowser();
});

describe('web push status', () => {
  it('is unsupported without the browser APIs, and asks iPhones to install the web app', async () => {
    removePush();
    await expect(pushStatus(fakePb())).resolves.toMatchObject({ state: 'unsupported' });
    removePush({ ios: true });
    await expect(pushStatus(fakePb())).resolves.toMatchObject({ state: 'needs-install' });
    removePush({ ios: true, standalone: true });
    await expect(pushStatus(fakePb())).resolves.toMatchObject({ state: 'unsupported' });
  });

  it('knows when the server has push off, or the browser said no', async () => {
    await expect(pushStatus(fakePb({ key: '' }))).resolves.toMatchObject({ state: 'server-off' });
    browser.permission = 'denied';
    await expect(pushStatus(fakePb())).resolves.toMatchObject({ state: 'denied' });
  });

  it('is on only with a server record for this browser', async () => {
    const pb = fakePb();
    await expect(pushStatus(pb)).resolves.toEqual({ state: 'off', alle: false, events: false, news: false, live: false });
    await enablePush(pb, { ...SETTINGS, alle: true });
    await expect(pushStatus(pb)).resolves.toEqual({ state: 'on', alle: true, events: true, news: true, live: true });
    // Another account on the same browser: the record belongs to someone else
    pb.rows.length = 0;
    await expect(pushStatus(pb)).resolves.toMatchObject({ state: 'off' });
  });
});

describe('turning web push on', () => {
  it('asks, registers the service worker under the web app path and saves the subscription', async () => {
    const pb = fakePb();
    await enablePush(pb, SETTINGS);
    expect(browser.registered).toEqual([{ url: '/SchildiApp/sw.js', scope: '/SchildiApp/' }]);
    expect(pushManager.subscribe).toHaveBeenCalledWith({ userVisibleOnly: true, applicationServerKey: keyBytes(KEY) });
    expect(pb.rows).toEqual([
      {
        id: '1',
        user: 'u1',
        endpoint: browser.sub!.endpoint,
        p256dh: 'P256',
        auth: 'AUTH',
        lang: 'de',
        alle: false,
        events: true,
        news: true,
        live: true,
      },
    ]);
  });

  it('stops when the browser says no, before subscribing', async () => {
    browser.answer = 'denied';
    const pb = fakePb();
    await expect(enablePush(pb, SETTINGS)).rejects.toThrow('permission denied');
    expect(pushManager.subscribe).not.toHaveBeenCalled();
    expect(pb.rows).toEqual([]);
  });

  it('needs a login and a server with push', async () => {
    await expect(enablePush(fakePb({ loggedIn: false }), SETTINGS)).rejects.toThrow('not logged in');
    await expect(enablePush(fakePb({ key: '' }), SETTINGS)).rejects.toThrow('push is off');
    expect((globalThis as unknown as { Notification: { requestPermission: jest.Mock } }).Notification.requestPermission).not.toHaveBeenCalled();
  });

  it('keeps a subscription made with the same key', async () => {
    browser.sub = makeSub(keyBytes(KEY));
    const existing = browser.sub;
    await enablePush(fakePb(), SETTINGS);
    expect(existing.unsubscribe).not.toHaveBeenCalled();
    expect(pushManager.subscribe).not.toHaveBeenCalled();
  });

  it('replaces a subscription made with an old server key', async () => {
    browser.sub = makeSub(keyBytes(OLD_KEY));
    const old = browser.sub;
    const pb = fakePb();
    await enablePush(pb, SETTINGS);
    expect(old.unsubscribe).toHaveBeenCalled();
    expect(pushManager.subscribe).toHaveBeenCalled();
    expect(pb.rows[0].endpoint).not.toBe(old.endpoint);
  });
});

describe('changing and turning off web push', () => {
  it('updates the topics of this browser only', async () => {
    const pb = fakePb();
    await updatePush(pb, { news: false });
    expect(pb.rows).toEqual([]);
    await enablePush(pb, SETTINGS);
    await updatePush(pb, { news: false, lang: 'en' });
    expect(pb.rows[0]).toMatchObject({ news: false, lang: 'en', events: true });
  });

  it('removes the server record and the subscription', async () => {
    const pb = fakePb();
    await enablePush(pb, SETTINGS);
    const sub = browser.sub!;
    await disablePush(pb);
    expect(pb.rows).toEqual([]);
    expect(sub.unsubscribe).toHaveBeenCalled();
  });

  it('unsubscribes the browser even when the server is not reachable', async () => {
    const pb = fakePb();
    await enablePush(pb, SETTINGS);
    const sub = browser.sub!;
    pb.collection = (() => ({
      getList: async () => {
        throw new Error('offline');
      },
    })) as never;
    await expect(disablePush(pb)).rejects.toThrow('offline');
    expect(sub.unsubscribe).toHaveBeenCalled();
  });

  it('does nothing without push support or a subscription', async () => {
    const pb = fakePb();
    await expect(disablePush(pb)).resolves.toBeUndefined();
    removePush();
    await expect(updatePush(pb, { news: false })).resolves.toBeUndefined();
    await expect(disablePush(pb)).resolves.toBeUndefined();
  });
});
