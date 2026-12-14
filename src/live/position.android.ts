import { Location, LocationProfile } from 'expo-location/next';

import type { Fix, ServiceText, Watch } from './position';

export type { Fix, ServiceText, Watch } from './position';

/**
 * The phone's position on Android, through expo-location's newer API: it uses Google Play services
 * when the phone has them and Android's own location service otherwise (e.g. GrapheneOS, /e/OS,
 * LineageOS without Google). The classic API only works with Google Play services.
 */

export async function requestPermission(): Promise<boolean> {
  return (await Location.requestForegroundPermissions()).granted;
}

export async function watchFixes(precise: boolean, onFix: (fix: Fix) => void): Promise<Watch> {
  const handle = Location.watchPosition({
    profile: precise ? LocationProfile.OTHER_NAVIGATION : LocationProfile.DEFAULT,
    onPosition: (p) =>
      onFix({ lat: p.coordinates.latitude, lng: p.coordinates.longitude, accuracy: p.horizontalAccuracy ?? undefined }),
  });
  return { stop: () => handle.dispose() };
}

/**
 * Starts the foreground service (a notification while it runs). Watchers keep getting positions
 * in the background while it runs; without it Android stops them when the app leaves the screen.
 */
export async function startService(text: ServiceText): Promise<void> {
  // Android 13+: the notification is only shown with this permission (the service runs either way)
  await Location.requestNotificationPermissions().catch(() => null);
  await Location.ensureBackgroundSessionStarted({
    notificationTitle: text.title,
    notificationBody: text.body,
    notificationColor: text.color,
    stopOnTaskRemoved: true,
  });
}

export async function stopService(): Promise<void> {
  await Location.stopBackgroundSession();
}
