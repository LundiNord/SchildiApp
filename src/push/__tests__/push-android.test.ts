import AsyncStorage from '@react-native-async-storage/async-storage';

import { disablePush, enablePush, openTappedNotifications, pushStatus } from '@/push/push';

// The native push code, as the Android app runs it
jest.mock('react-native', () => ({ Platform: { OS: 'android' } }));
jest.mock('expo-constants', () => ({
  __esModule: true,
  default: {},
  ExecutionEnvironment: { Bare: 'bare', Standalone: 'standalone', StoreClient: 'storeClient' },
  executionEnvironment: 'standalone',
}));

const N = {
  granted: false,
  canAskAgain: true,
  token: 'tokenA-1234567890abcdefghij',
  lastResponse: null as unknown,
  listeners: [] as ((r: unknown) => void)[],
};
jest.mock('expo-notifications', () => ({
  AndroidImportance: { HIGH: 4 },
  getPermissionsAsync: jest.fn(async () => ({ granted: N.granted, canAskAgain: N.canAskAgain, status: 'x' })),
  requestPermissionsAsync: jest.fn(async () => {
    N.granted = true;
    return { granted: true, status: 'granted' };
  }),
  setNotificationChannelAsync: jest.fn(async () => null),
  getDevicePushTokenAsync: jest.fn(async () => ({ type: 'android', data: N.token })),
  setNotificationHandler: jest.fn(),
  getLastNotificationResponse: jest.fn(() => N.lastResponse),
  clearLastNotificationResponse: jest.fn(),
  addNotificationResponseReceivedListener: jest.fn((fn: (r: unknown) => void) => {
    N.listeners.push(fn);
    return { remove: () => (N.listeners = N.listeners.filter((l) => l !== fn)) };
  }),
}));

/** The native UnifiedPush module: a distributor app (ntfy) that answers register() at once */
const mockUp = {
  distributors: [] as { id: string; name: string }[],
  reg: { distributor: null, url: null, p256dh: null, auth: null, failed: null } as Record<string, string | null>,
  /** What the distributor does on register: hand out this address, or fail */
  answer: { url: 'https://ntfy.sh/upAAA' as string | null, failed: null as string | null },
  register: jest.fn(async (distributor: string) => {
    mockUp.reg = mockUp.answer.failed
      ? { ...mockUp.reg, failed: mockUp.answer.failed }
      : { distributor, url: mockUp.answer.url, p256dh: 'pubkey', auth: 'authkey', failed: null };
  }),
  unregister: jest.fn(async () => {
    mockUp.reg = { distributor: null, url: null, p256dh: null, auth: null, failed: null };
  }),
};
jest.mock('../../../modules/unified-push', () => ({
  __esModule: true,
  default: {
    distributors: () => mockUp.distributors,
    current: () => mockUp.reg,
    register: (...a: [string]) => mockUp.register(...a),
    unregister: () => mockUp.unregister(),
  },
}));

/** Just enough PocketBase for push.ts: the key route and the push_subscriptions collection */
function fakePb(android = true, unifiedPush = false) {
  const records: { id: string; user: string; endpoint: string; lang: string; alle: boolean; p256dh?: string; auth?: string }[] = [];
  let next = 1;
  const pb = {
    records,
    authStore: { record: { id: 'u1' } },
    send: jest.fn(async () => ({ publicKey: 'VAPIDKEY', android, unifiedPush })),
    filter: (_: string, p: { endpoint: string }) => p.endpoint,
    collection: () => ({
      getList: async (_a: number, _b: number, { filter }: { filter: string }) => ({
        items: records.filter((r) => r.endpoint === filter),
      }),
      create: async (body: Omit<(typeof records)[number], 'id'>) => {
        records.push({ id: String(next++), ...body });
      },
      update: async (id: string, body: object) => Object.assign(records.find((r) => r.id === id)!, body),
      delete: async (id: string) => {
        records.splice(
          records.findIndex((r) => r.id === id),
          1,
        );
      },
    }),
  };
  return pb as typeof pb & Parameters<typeof pushStatus>[0];
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

beforeEach(async () => {
  N.granted = false;
  N.canAskAgain = true;
  N.token = 'tokenA-1234567890abcdefghij';
  N.lastResponse = null;
  N.listeners = [];
  mockUp.distributors = [];
  mockUp.reg = { distributor: null, url: null, p256dh: null, auth: null, failed: null };
  mockUp.answer = { url: 'https://ntfy.sh/upAAA', failed: null };
  await AsyncStorage.clear();
});

describe('Android push', () => {
  it('says when the server has no Firebase account', async () => {
    await expect(pushStatus(fakePb(false))).resolves.toEqual({ state: 'server-off', alle: false, events: false, news: false, live: false });
  });

  it('is off until turned on, and blocked once Android stops asking', async () => {
    await expect(pushStatus(fakePb())).resolves.toEqual({ state: 'off', alle: false, events: false, news: false, live: false, distributors: [] });
    N.canAskAgain = false;
    await expect(pushStatus(fakePb())).resolves.toEqual({ state: 'denied', alle: false, events: false, news: false, live: false, distributors: [] });
  });

  it('registers the Firebase token as an fcm: endpoint and removes it again', async () => {
    const pb = fakePb();
    await enablePush(pb, { lang: 'en', alle: true, events: true, news: false, live: false });
    expect(pb.records).toEqual([
      { id: '1', user: 'u1', endpoint: 'fcm:tokenA-1234567890abcdefghij', lang: 'en', alle: true, events: true, news: false, live: false },
    ]);
    await expect(pushStatus(pb)).resolves.toEqual({ state: 'on', alle: true, events: true, news: false, live: false, distributors: [], via: 'firebase' });
    await disablePush(pb);
    expect(pb.records).toEqual([]);
    await expect(pushStatus(pb)).resolves.toEqual({ state: 'off', alle: false, events: false, news: false, live: false, distributors: [] });
  });

  it('moves the subscription when Firebase hands out a new token', async () => {
    const pb = fakePb();
    await enablePush(pb, { lang: 'de', alle: false, events: true, news: true, live: true });
    N.token = 'tokenB-1234567890abcdefghij';
    await expect(pushStatus(pb)).resolves.toEqual({ state: 'on', alle: false, events: true, news: true, live: true, distributors: [], via: 'firebase' });
    expect(pb.records.map((r) => r.endpoint)).toEqual(['fcm:tokenB-1234567890abcdefghij']);
  });

  it('opens the chat of a tapped notification, also the one that started the app', async () => {
    const opened: string[] = [];
    const tap = (path: unknown) => ({ notification: { request: { content: { data: { path } } } } });
    N.lastResponse = tap('/chat/abc123');
    const stop = openTappedNotifications((p) => opened.push(p));
    await flush();
    N.listeners.forEach((l) => l(tap('/chat/def456')));
    N.listeners.forEach((l) => l(tap('https://evil.example')));
    expect(opened).toEqual(['/chat/abc123', '/chat/def456']);
    stop();
    expect(N.listeners).toHaveLength(0);
  });

  it('opens programme items, news, tasks and the live map from notifications, nothing else', async () => {
    const opened: string[] = [];
    const tap = (path: unknown) => ({ notification: { request: { content: { data: { path } } } } });
    const stop = openTappedNotifications((p) => opened.push(p));
    await flush();
    for (const path of ['/event/ev1', '/ersti/news', '/ersti/tickets', '/tutor/more', '/tutor/tasks', '/live', '/tutor/tasks/x', '/ersti/tickets/x', '/event/../admin', '/admin/users', '/ersti/news/x', '/live/x']) {
      N.listeners.forEach((l) => l(tap(path)));
    }
    expect(opened).toEqual(['/event/ev1', '/ersti/news', '/ersti/tickets', '/tutor/more', '/tutor/tasks', '/live']);
    stop();
  });
});

describe('Android push through UnifiedPush', () => {
  const settings = { lang: 'de' as const, alle: false, events: true, news: true, live: true };

  it('offers installed distributors when the server supports UnifiedPush, also without Firebase', async () => {
    mockUp.distributors = [{ id: 'io.heckel.ntfy', name: 'ntfy' }];
    await expect(pushStatus(fakePb(false, true))).resolves.toMatchObject({ state: 'off', distributors: mockUp.distributors });
    await expect(pushStatus(fakePb(true, false))).resolves.toMatchObject({ state: 'off', distributors: [] });
    await expect(pushStatus(fakePb(false, false))).resolves.toMatchObject({ state: 'server-off' });
  });

  it("registers the distributor's address with its keys, and removes it again", async () => {
    mockUp.distributors = [{ id: 'io.heckel.ntfy', name: 'ntfy' }];
    const pb = fakePb(false, true);
    await enablePush(pb, settings, 'io.heckel.ntfy');
    expect(mockUp.register).toHaveBeenCalledWith('io.heckel.ntfy', 'VAPIDKEY', 'schildi');
    expect(pb.records).toEqual([
      { id: '1', user: 'u1', endpoint: 'up:https://ntfy.sh/upAAA', p256dh: 'pubkey', auth: 'authkey', ...settings },
    ]);
    await expect(pushStatus(pb)).resolves.toMatchObject({ state: 'on', via: 'unifiedpush', distributorName: 'ntfy', news: true });
    await disablePush(pb);
    expect(pb.records).toEqual([]);
    expect(mockUp.unregister).toHaveBeenCalled();
    await expect(pushStatus(pb)).resolves.toMatchObject({ state: 'off' });
  });

  it('moves the subscription when the distributor hands out a new address', async () => {
    const pb = fakePb(false, true);
    await enablePush(pb, settings, 'io.heckel.ntfy');
    mockUp.reg = { ...mockUp.reg, url: 'https://ntfy.sh/upBBB' };
    await expect(pushStatus(pb)).resolves.toMatchObject({ state: 'on', via: 'unifiedpush' });
    expect(pb.records.map((r) => r.endpoint)).toEqual(['up:https://ntfy.sh/upBBB']);
  });

  it('turns off when the distributor app is gone', async () => {
    const pb = fakePb(false, true);
    await enablePush(pb, settings, 'io.heckel.ntfy');
    mockUp.reg = { distributor: null, url: null, p256dh: null, auth: null, failed: null };
    await expect(pushStatus(pb)).resolves.toMatchObject({ state: 'off' });
    expect(pb.records).toEqual([]);
  });

  it('fails when the distributor refuses, and saves nothing', async () => {
    mockUp.answer = { url: null, failed: 'NETWORK' };
    const pb = fakePb(false, true);
    await expect(enablePush(pb, settings, 'io.heckel.ntfy')).rejects.toThrow('unifiedpush NETWORK');
    expect(pb.records).toEqual([]);
  });
});
