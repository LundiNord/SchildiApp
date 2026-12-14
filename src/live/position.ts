import * as Location from 'expo-location';

/**
 * The phone's position, for live.ts. iOS and web use expo-location's classic API; Android has its
 * own file (position.android.ts), because the classic API needs Google Play services there.
 */

export type Fix = { lat: number; lng: number; accuracy?: number };
export type Watch = { stop(): void };
export type ServiceText = { title: string; body: string; color: number };

/** Asks for the location permission while the app is in use. */
export async function requestPermission(): Promise<boolean> {
  return (await Location.requestForegroundPermissionsAsync()).granted;
}

/** Reports the position until stopped. `precise`: for sharing; otherwise for the own dot on the map. */
export async function watchFixes(precise: boolean, onFix: (fix: Fix) => void): Promise<Watch> {
  const sub = await Location.watchPositionAsync(
    precise
      ? { accuracy: Location.Accuracy.High, timeInterval: 5000, distanceInterval: 5 }
      : { accuracy: Location.Accuracy.Balanced, timeInterval: 5000, distanceInterval: 10 },
    (loc) => onFix({ lat: loc.coords.latitude, lng: loc.coords.longitude, accuracy: loc.coords.accuracy ?? undefined }),
  );
  return { stop: () => sub.remove() };
}

/** Keeps the watcher running with the screen off. Only Android builds do that. */
export async function startService(_text: ServiceText): Promise<void> {}

export async function stopService(): Promise<void> {}
