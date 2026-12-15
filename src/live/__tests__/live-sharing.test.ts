import type * as LiveModule from '@/live/live';

/**
 * Sharing a tutor's location (live.ts): permission, throttling, expiry, the server record,
 * and the background service of APK builds made with LIVE_BACKGROUND=1.
 */

const mockEnv = { os: 'ios', background: false, appState: 'active' };
jest.mock('react-native', () => ({
  Platform: {
    get OS() {
      return mockEnv.os;
    },
  },
  AppState: {
    get currentState() {
      return mockEnv.appState;
    },
  },
}));
jest.mock('expo-constants', () => ({
  __esModule: true,
  default: {
    get expoConfig() {
      return { extra: { liveBackground: mockEnv.background } };
    },
  },
}));

// useShareState() outside of a component: read the store directly
jest.mock('react', () => ({
  ...jest.requireActual('react'),
  useSyncExternalStore: (_subscribe: unknown, get: () => unknown) => get(),
}));

const mockLocation = {
  granted: true,
  watchers: [] as { precise: boolean; cb: (fix: unknown) => void; stop: jest.Mock }[],
};
jest.mock('@/live/position', () => ({
  requestPermission: jest.fn(async () => mockLocation.granted),
  watchFixes: jest.fn(async (precise: boolean, cb: (fix: unknown) => void) => {
    const w = { precise, cb, stop: jest.fn() };
    mockLocation.watchers.push(w);
    return w;
  }),
  startService: jest.fn(async () => undefined),
  stopService: jest.fn(async () => undefined),
}));
jest.mock('expo-keep-awake', () => ({
  activateKeepAwakeAsync: jest.fn(async () => undefined),
  deactivateKeepAwake: jest.fn(async () => undefined),
}));

/** The live_locations collection, one record per tutor */
const mockServer = {
  records: new Map<string, Record<string, unknown>>(),
  calls: [] as string[],
  offline: false,
  userId: 'tutor1' as string | undefined,
};
jest.mock('@/backend/pb', () => ({
  getPb: () => ({
    authStore: {
      get record() {
        return mockServer.userId ? { id: mockServer.userId } : null;
      },
    },
    collection: () => ({
      update: async (id: string, body: Record<string, unknown>) => {
        mockServer.calls.push(`update ${id}`);
        if (mockServer.offline) throw Object.assign(new Error('offline'), { status: 0 });
        if (!mockServer.records.has(id)) throw Object.assign(new Error('not found'), { status: 404 });
        mockServer.records.set(id, { ...mockServer.records.get(id), ...body });
      },
      create: async (body: Record<string, unknown>) => {
        mockServer.calls.push(`create ${body.id}`);
        mockServer.records.set(String(body.id), body);
      },
      delete: async (id: string) => {
        mockServer.calls.push(`delete ${id}`);
        mockServer.records.delete(id);
      },
    }),
  }),
}));

const Position = jest.requireMock('@/live/position');
const KeepAwake = jest.requireMock('expo-keep-awake');

const position = (lat: number, lng: number, accuracy = 10) => ({ lat, lng, accuracy });
const MINUTE = 60 * 1000;

/** live.ts with fresh module state, as Android background build or as foreground build */
function loadLive(background = false): typeof LiveModule {
  mockEnv.os = background ? 'android' : 'ios';
  mockEnv.background = background;
  mockEnv.appState = 'active';
  let live!: typeof LiveModule;
  jest.isolateModules(() => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    live = require('@/live/live');
  });
  return live;
}

/** Lets awaited promises inside live.ts finish */
const settle = async () => {
  for (let i = 0; i < 10; i++) await Promise.resolve();
};

beforeEach(() => {
  jest.useFakeTimers({ now: new Date('2026-10-13T08:00:00Z') });
  jest.clearAllMocks();
  mockLocation.granted = true;
  mockLocation.watchers = [];
  mockServer.records.clear();
  mockServer.calls = [];
  mockServer.offline = false;
  mockServer.userId = 'tutor1';
});

afterEach(() => jest.useRealTimers());

describe('sharing in the foreground', () => {
  it('stays off without the location permission', async () => {
    const live = loadLive();
    mockLocation.granted = false;
    await live.startSharing(60, 'Tour');
    expect(live.useShareState()).toEqual({ status: 'off', error: 'permission' });
    expect(Position.watchFixes).not.toHaveBeenCalled();
    expect(mockServer.calls).toEqual([]);
  });

  it('creates the record under the tutor id with the first point, then updates it', async () => {
    const live = loadLive();
    await live.startSharing(60, '  Tour A  ');
    expect(live.useShareState()).toMatchObject({ status: 'starting', label: 'Tour A', until: Date.now() + 60 * MINUTE });
    expect(KeepAwake.activateKeepAwakeAsync).toHaveBeenCalledWith('live-location');
    expect(Position.startService).not.toHaveBeenCalled();
    expect(Position.watchFixes).toHaveBeenCalledWith(true, expect.any(Function));

    mockLocation.watchers[0].cb(position(49.01, 8.41, 7));
    await jest.advanceTimersByTimeAsync(0);
    expect(mockServer.calls).toEqual(['update tutor1', 'create tutor1']);
    expect(mockServer.records.get('tutor1')).toEqual({
      id: 'tutor1',
      user: 'tutor1',
      lat: 49.01,
      lng: 8.41,
      accuracy: 7,
      until: '2026-10-13T09:00:00.000Z',
      label: 'Tour A',
    });
    expect(live.useShareState()).toMatchObject({ status: 'on', lastSent: Date.now(), accuracy: 7 });

    await jest.advanceTimersByTimeAsync(10_000);
    mockLocation.watchers[0].cb(position(49.02, 8.42));
    await jest.advanceTimersByTimeAsync(0);
    expect(mockServer.calls.slice(2)).toEqual(['update tutor1']);
    expect(mockServer.records.get('tutor1')).toMatchObject({ lat: 49.02, lng: 8.42 });
  });

  it('sends at most every 8 seconds, always the latest point', async () => {
    const live = loadLive();
    await live.startSharing(30, '');
    const report = mockLocation.watchers[0].cb;
    report(position(49.0, 8.4));
    await jest.advanceTimersByTimeAsync(0);
    report(position(49.1, 8.4));
    await jest.advanceTimersByTimeAsync(1000);
    report(position(49.2, 8.4));
    await jest.advanceTimersByTimeAsync(5000);
    expect(mockServer.calls).toHaveLength(2); // the first point: update (404) + create
    await jest.advanceTimersByTimeAsync(2000);
    expect(mockServer.calls).toHaveLength(3);
    expect(mockServer.records.get('tutor1')).toMatchObject({ lat: 49.2 });
  });

  it('stops and deletes the point when the time is up', async () => {
    const live = loadLive();
    await live.startSharing(30, '');
    mockLocation.watchers[0].cb(position(49, 8.4));
    await jest.advanceTimersByTimeAsync(0);
    expect(mockServer.records.has('tutor1')).toBe(true);
    await jest.advanceTimersByTimeAsync(30 * MINUTE);
    expect(live.useShareState()).toEqual({ status: 'off' });
    expect(mockLocation.watchers[0].stop).toHaveBeenCalled();
    expect(KeepAwake.deactivateKeepAwake).toHaveBeenCalledWith('live-location');
    expect(mockServer.records.has('tutor1')).toBe(false);
  });

  it('never shares longer than 3 hours', async () => {
    const live = loadLive();
    await live.startSharing(600, '');
    expect(live.useShareState()).toMatchObject({ until: Date.now() + 180 * MINUTE });
  });

  it('ignores points that come in after the time is up', async () => {
    const live = loadLive();
    await live.startSharing(30, '');
    const report = mockLocation.watchers[0].cb;
    // The phone was asleep: the stop timer hasn't fired yet, but the time is over
    jest.setSystemTime(Date.now() + 31 * MINUTE);
    report(position(49, 8.4));
    await settle();
    expect(live.useShareState()).toEqual({ status: 'off' });
    expect(mockServer.calls.filter((c) => c.startsWith('create'))).toEqual([]);
  });

  it('keeps going when the network drops for a moment', async () => {
    const live = loadLive();
    await live.startSharing(30, '');
    mockServer.offline = true;
    mockLocation.watchers[0].cb(position(49, 8.4));
    await jest.advanceTimersByTimeAsync(0);
    expect(live.useShareState()).toMatchObject({ status: 'starting' });
    mockServer.offline = false;
    await jest.advanceTimersByTimeAsync(8000);
    mockLocation.watchers[0].cb(position(49.1, 8.4));
    await jest.advanceTimersByTimeAsync(0);
    expect(live.useShareState()).toMatchObject({ status: 'on' });
    expect(mockServer.records.get('tutor1')).toMatchObject({ lat: 49.1 });
  });

  it('stopping deletes the point; a new share keeps it until the next point', async () => {
    const live = loadLive();
    await live.startSharing(30, 'A');
    mockLocation.watchers[0].cb(position(49, 8.4));
    await jest.advanceTimersByTimeAsync(0);

    await live.startSharing(60, 'B');
    expect(mockServer.calls).not.toContain('delete tutor1');
    expect(mockLocation.watchers[0].stop).toHaveBeenCalled();
    expect(mockLocation.watchers).toHaveLength(2);

    await live.stopSharing();
    expect(mockServer.calls).toContain('delete tutor1');
    expect(live.useShareState()).toEqual({ status: 'off' });
  });

  it('does nothing on stop when nothing was shared, unless forced', async () => {
    const live = loadLive();
    await live.stopSharing();
    expect(mockServer.calls).toEqual([]);
    await live.stopSharing({ force: true });
    expect(mockServer.calls).toEqual(['delete tutor1']);
    expect(KeepAwake.deactivateKeepAwake).not.toHaveBeenCalled();
  });

  it('a stop while asking for permission (e.g. logout) wins: no watcher starts afterwards', async () => {
    const live = loadLive();
    let grant: (granted: boolean) => void = () => {};
    Position.requestPermission.mockImplementationOnce(() => new Promise<boolean>((resolve) => (grant = resolve)));
    const starting = live.startSharing(30, '');
    await jest.advanceTimersByTimeAsync(0);
    await live.stopSharing();
    grant(true);
    await starting;
    expect(Position.watchFixes).not.toHaveBeenCalled();
    expect(KeepAwake.activateKeepAwakeAsync).not.toHaveBeenCalled();
    expect(live.useShareState()).toEqual({ status: 'off' });
  });

  it('turns off with an error when the location service fails', async () => {
    const live = loadLive();
    Position.watchFixes.mockRejectedValueOnce(new Error('location off'));
    await live.startSharing(30, '');
    expect(live.useShareState()).toEqual({ status: 'off', error: 'failed' });
  });
});

describe('sharing in the background (APK builds)', () => {
  it('starts the foreground service and a watcher, without keeping the screen on', async () => {
    const live = loadLive(true);
    expect(live.backgroundSharing()).toBe(true);

    await live.startSharing(60, '');
    expect(Position.startService).toHaveBeenCalledWith(
      expect.objectContaining({ title: expect.any(String), body: expect.any(String), color: 0x2e8b57 }),
    );
    expect(Position.watchFixes).toHaveBeenCalledWith(true, expect.any(Function));
    expect(KeepAwake.activateKeepAwakeAsync).not.toHaveBeenCalled();

    await live.stopSharing();
    expect(mockLocation.watchers[0].stop).toHaveBeenCalled();
    expect(Position.stopService).toHaveBeenCalled();
  });

  it('turns off with an error when the service cannot start', async () => {
    const live = loadLive(true);
    Position.startService.mockRejectedValueOnce(new Error('no permission'));
    await live.startSharing(60, '');
    expect(live.useShareState()).toEqual({ status: 'off', error: 'failed' });
    expect(Position.stopService).toHaveBeenCalled();
  });

  it('with the screen off, sends points right away (timers may not run), at most every 8 seconds', async () => {
    const live = loadLive(true);
    await live.startSharing(60, '');
    const report = mockLocation.watchers[0].cb;
    mockEnv.appState = 'background';

    report(position(49.5, 8.5));
    await settle();
    expect(mockServer.records.get('tutor1')).toMatchObject({ lat: 49.5, lng: 8.5 });

    jest.setSystemTime(Date.now() + 3000);
    report(position(48, 8));
    await settle();
    expect(mockServer.records.get('tutor1')).toMatchObject({ lat: 49.5 });

    jest.setSystemTime(Date.now() + 6000);
    report(position(48, 8));
    await settle();
    expect(mockServer.records.get('tutor1')).toMatchObject({ lat: 48 });
  });

  it('ends the service when points arrive after the time is up', async () => {
    const live = loadLive(true);
    await live.startSharing(30, '');
    mockEnv.appState = 'background';
    jest.setSystemTime(Date.now() + 31 * MINUTE);
    mockLocation.watchers[0].cb(position(49, 8.4));
    await settle();
    expect(live.useShareState()).toEqual({ status: 'off' });
    expect(Position.stopService).toHaveBeenCalled();
    expect(mockServer.records.has('tutor1')).toBe(false);
  });

  it('a stop while the service starts ends the service it started and starts no watcher', async () => {
    const live = loadLive(true);
    let started: () => void = () => {};
    Position.startService.mockImplementationOnce(() => new Promise<undefined>((resolve) => (started = () => resolve(undefined))));
    const starting = live.startSharing(60, '');
    await jest.advanceTimersByTimeAsync(0);
    await live.stopSharing();
    Position.stopService.mockClear();
    started();
    await starting;
    expect(Position.watchFixes).not.toHaveBeenCalled();
    expect(Position.stopService).toHaveBeenCalled();
    expect(live.useShareState()).toEqual({ status: 'off' });
  });

  it('a forced stop (share left over from before the app closed) also ends the service', async () => {
    const live = loadLive(true);
    await live.stopSharing({ force: true });
    expect(Position.stopService).toHaveBeenCalled();
    expect(mockServer.calls).toEqual(['delete tutor1']);
  });
});
