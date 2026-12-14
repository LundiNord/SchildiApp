/**
 * position.android.ts: Android positions through expo-location's newer API, which falls back to
 * Android's own location service on phones without Google Play services.
 */

const mockNext = {
  granted: true,
  onPosition: undefined as undefined | ((p: unknown) => void),
  dispose: jest.fn(),
};
jest.mock('expo-location/next', () => ({
  LocationProfile: { DEFAULT: 'default', OTHER_NAVIGATION: 'otherNavigation' },
  Location: {
    requestForegroundPermissions: jest.fn(async () => ({ granted: mockNext.granted })),
    watchPosition: jest.fn(({ onPosition }: { onPosition: (p: unknown) => void }) => {
      mockNext.onPosition = onPosition;
      return { dispose: mockNext.dispose };
    }),
    requestNotificationPermissions: jest.fn(async () => ({ granted: true })),
    ensureBackgroundSessionStarted: jest.fn(async () => undefined),
    stopBackgroundSession: jest.fn(async () => undefined),
  },
}));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const position: typeof import('@/live/position.android') = require('@/live/position.android');
const { Location } = jest.requireMock('expo-location/next');

beforeEach(() => {
  jest.clearAllMocks();
  mockNext.granted = true;
});

it('asks for the location permission while in use', async () => {
  expect(await position.requestPermission()).toBe(true);
  mockNext.granted = false;
  expect(await position.requestPermission()).toBe(false);
});

it('watches with a precise profile for sharing and a default one for the own dot', async () => {
  const fixes: unknown[] = [];
  const watch = await position.watchFixes(true, (f) => fixes.push(f));
  expect(Location.watchPosition).toHaveBeenCalledWith(expect.objectContaining({ profile: 'otherNavigation' }));
  mockNext.onPosition?.({ coordinates: { latitude: 49.01, longitude: 8.41 }, horizontalAccuracy: 6, timestamp: 0 });
  mockNext.onPosition?.({ coordinates: { latitude: 49.02, longitude: 8.42 }, horizontalAccuracy: null, timestamp: 0 });
  expect(fixes).toEqual([
    { lat: 49.01, lng: 8.41, accuracy: 6 },
    { lat: 49.02, lng: 8.42, accuracy: undefined },
  ]);
  watch.stop();
  expect(mockNext.dispose).toHaveBeenCalled();

  await position.watchFixes(false, () => {});
  expect(Location.watchPosition).toHaveBeenLastCalledWith(expect.objectContaining({ profile: 'default' }));
});

it('runs the foreground service with the notification text, and stops it', async () => {
  await position.startService({ title: 'Standort wird geteilt', body: 'bis 10:00', color: 0x2e8b57 });
  expect(Location.requestNotificationPermissions).toHaveBeenCalled();
  expect(Location.ensureBackgroundSessionStarted).toHaveBeenCalledWith({
    notificationTitle: 'Standort wird geteilt',
    notificationBody: 'bis 10:00',
    notificationColor: 0x2e8b57,
    stopOnTaskRemoved: true,
  });
  await position.stopService();
  expect(Location.stopBackgroundSession).toHaveBeenCalled();
});

it('still starts the service when the notification permission request fails', async () => {
  Location.requestNotificationPermissions.mockRejectedValueOnce(new Error('x'));
  await position.startService({ title: 't', body: 'b', color: 0 });
  expect(Location.ensureBackgroundSessionStarted).toHaveBeenCalled();
});
