import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import type PocketBase from 'pocketbase';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { Platform } from 'react-native';

import { getPb } from '@/backend/pb';
import { localeTag, strings } from '@/i18n';

import type { LatLng } from './geo';

/**
 * Live locations of tutors (server: pb_migrations/1765401600_live_locations.js).
 * - Tutors share while the app is open, for a time they choose (at most 3 hours). Only the latest
 *   point is on the server; stopping (or the time running out) deletes it.
 * - Android builds made with LIVE_BACKGROUND=1 (APKs handed out directly, see app.config.js) keep
 *   sharing with the screen off: a foreground service with a notification delivers the points.
 * - Everyone logged in sees the shared locations live, through PocketBase realtime.
 */

export type LiveLocation = LatLng & {
  id: string;
  userId: string;
  name: string;
  label: string;
  accuracy?: number;
  /** ms since 1970 */
  until: number;
  updated: number;
};

/** Durations tutors can pick, in minutes */
export const SHARE_MINUTES = [30, 60, 120, 180] as const;
/** Don't send more often than this, however fast the phone reports */
const MIN_SEND_MS = 8000;

const COLLECTION = 'live_locations';
const BACKGROUND_TASK = 'schildi-live-location';
/** Account that shares from this device right now; outlives the app being closed while sharing */
const SHARING_HERE_KEY = 'schildi-app/live-sharing';

/**
 * Whether this device started the account's current share. A point of the account that this
 * device didn't start comes from another device (e.g. the phone, while the web app is open) and
 * must not be removed as "left over".
 */
export async function sharedFromHere(userId: string): Promise<boolean> {
  return (await AsyncStorage.getItem(SHARING_HERE_KEY).catch(() => null)) === userId;
}

/** This build shares in the background (Android only, set at build time) */
export const backgroundSharing = () =>
  Platform.OS === 'android' && (Constants.expoConfig?.extra as { liveBackground?: boolean } | undefined)?.liveBackground === true;

/** PocketBase dates look like "2026-12-12 11:00:00.000Z" */
const parseDate = (value: unknown) => (typeof value === 'string' && value ? Date.parse(value.replace(' ', 'T')) : 0);

export function fromRecord(r: Record<string, unknown>): LiveLocation {
  return {
    id: String(r.id),
    userId: String(r.user ?? ''),
    name: String(r.name ?? ''),
    label: String(r.label ?? ''),
    lat: Number(r.lat),
    lng: Number(r.lng),
    accuracy: typeof r.accuracy === 'number' && r.accuracy > 0 ? r.accuracy : undefined,
    until: parseDate(r.until),
    updated: parseDate(r.updated),
  };
}

/** Changes a list by one realtime event */
export function applyEvent(list: LiveLocation[], action: string, record: LiveLocation): LiveLocation[] {
  const rest = list.filter((l) => l.id !== record.id);
  return action === 'delete' ? rest : [...rest, record];
}

/** The ones still shared at `now`, newest first */
export function active(list: LiveLocation[], now: number): LiveLocation[] {
  return list.filter((l) => l.until > now).sort((a, b) => b.updated - a.updated);
}

/** Ticks every few seconds, so expired locations vanish and "x min ago" stays right */
export function useNow(intervalMs = 15000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(timer);
  }, [intervalMs]);
  return now;
}

/** Shared locations, kept up to date while the component is shown. */
export function useLiveLocations(enabled = true): LiveLocation[] {
  const [list, setList] = useState<LiveLocation[]>([]);
  const now = useNow();
  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    let unsubscribe: (() => void) | undefined;
    const pb = getPb();
    pb.collection(COLLECTION)
      .getFullList({ batch: 200 })
      .then((records) => !cancelled && setList(records.map((r) => fromRecord(r))))
      .catch(() => {});
    pb.collection(COLLECTION)
      .subscribe('*', (e) => !cancelled && setList((old) => applyEvent(old, e.action, fromRecord(e.record))))
      .then((unsub) => {
        if (cancelled) unsub();
        else unsubscribe = () => void unsub();
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      unsubscribe?.();
    };
  }, [enabled]);
  return enabled ? active(list, now) : [];
}

// ---- Sharing (tutors) ----

export type ShareState =
  | { status: 'off'; error?: 'permission' | 'failed' }
  | { status: 'starting'; until: number; label: string }
  | { status: 'on'; until: number; label: string; lastSent?: number; accuracy?: number };

let shareState: ShareState = { status: 'off' };
const listeners = new Set<() => void>();
let watcher: Location.LocationSubscription | undefined;
let stopTimer: ReturnType<typeof setTimeout> | undefined;
let lastSentAt = 0;
let pending: Location.LocationObject | undefined;
let sendTimer: ReturnType<typeof setTimeout> | undefined;
/** The current share has its record on the server */
let sentOnce = false;

function setShareState(next: ShareState) {
  shareState = next;
  listeners.forEach((l) => l());
}

export function useShareState(): ShareState {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => shareState,
    () => shareState,
  );
}

/**
 * Saves the point: the record's id is the tutor's own id, so there is only ever one.
 * mayCreate: false once this share has sent its first point. A missing record then means the
 * sharing was stopped elsewhere (another device of the tutor), and it isn't created again.
 * Returns false in that case.
 */
export async function sendPoint(
  pb: PocketBase,
  userId: string,
  point: { lat: number; lng: number; accuracy?: number | null },
  until: number,
  label: string,
  mayCreate = true,
): Promise<boolean> {
  const body = {
    user: userId,
    lat: point.lat,
    lng: point.lng,
    accuracy: point.accuracy ?? 0,
    until: new Date(until).toISOString(),
    label,
  };
  try {
    await pb.collection(COLLECTION).update(userId, body);
  } catch (err) {
    if ((err as { status?: number })?.status !== 404) throw err;
    if (!mayCreate) return false;
    await pb.collection(COLLECTION).create({ id: userId, ...body });
  }
  return true;
}

async function flush() {
  sendTimer = undefined;
  const pb = getPb();
  const userId = pb.authStore.record?.id;
  const state = shareState;
  const loc = pending;
  if (!loc || !userId || state.status === 'off') return;
  pending = undefined;
  lastSentAt = Date.now();
  try {
    const saved = await sendPoint(
      pb,
      userId,
      { lat: loc.coords.latitude, lng: loc.coords.longitude, accuracy: loc.coords.accuracy },
      state.until,
      state.label,
      !sentOnce,
    );
    if (!saved) {
      // Stopped on another device: stop here too
      await stopSharing({ keepRecord: true });
      return;
    }
    sentOnce = true;
    if (shareState.status !== 'off') {
      setShareState({ status: 'on', until: state.until, label: state.label, lastSent: lastSentAt, accuracy: loc.coords.accuracy ?? undefined });
    }
  } catch {
    // Offline for a moment: the next point tries again
  }
}

function onPosition(loc: Location.LocationObject) {
  if (shareState.status === 'off') return;
  if (Date.now() >= shareState.until) {
    void stopSharing();
    return;
  }
  pending = loc;
  if (sendTimer) return;
  const wait = Math.max(0, lastSentAt + MIN_SEND_MS - Date.now());
  sendTimer = setTimeout(flush, wait);
}

/** Points from the foreground service. Timers may not run in the background, so send right away. */
export function onBackgroundPositions(locations: Location.LocationObject[]) {
  const loc = locations[locations.length - 1];
  if (!loc || shareState.status === 'off') return;
  if (Date.now() >= shareState.until) {
    void stopSharing();
    return;
  }
  if (Date.now() - lastSentAt < MIN_SEND_MS) return;
  pending = loc;
  void flush();
}

if (backgroundSharing()) {
  // Must be defined when the app starts, outside of any component
  TaskManager.defineTask<{ locations: Location.LocationObject[] }>(BACKGROUND_TASK, async ({ data, error }) => {
    if (!error && data?.locations) onBackgroundPositions(data.locations);
  });
}

const timeOf = (ms: number) => new Date(ms).toLocaleTimeString(localeTag(), { hour: '2-digit', minute: '2-digit' });

/** Starts sharing this phone's location for `minutes`. Needs the location permission. */
export async function startSharing(minutes: number, label: string): Promise<void> {
  await stopSharing({ keepRecord: true });
  const until = Date.now() + Math.min(minutes, 180) * 60 * 1000;
  setShareState({ status: 'starting', until, label: label.trim() });
  try {
    const permission = await Location.requestForegroundPermissionsAsync();
    if (!permission.granted) {
      setShareState({ status: 'off', error: 'permission' });
      return;
    }
    const userId = getPb().authStore.record?.id;
    if (userId) await AsyncStorage.setItem(SHARING_HERE_KEY, userId).catch(() => {});
    if (backgroundSharing()) {
      // Android 13+: the service's notification is only shown with this permission (it runs either way)
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const N: typeof import('expo-notifications') = require('expo-notifications');
      await N.requestPermissionsAsync().catch(() => null);
      // Shown by Android while sharing runs; tapping it opens the app
      await Location.startLocationUpdatesAsync(BACKGROUND_TASK, {
        accuracy: Location.Accuracy.High,
        timeInterval: 10000,
        distanceInterval: 5,
        foregroundService: {
          notificationTitle: strings().live.serviceTitle,
          notificationBody: strings().live.serviceBody(timeOf(until)),
          // Accent from constants/theme (not imported: it pulls in the web CSS)
          notificationColor: '#2E8B57',
          killServiceOnDestroy: true,
        },
      });
    } else {
      watcher = await Location.watchPositionAsync(
        { accuracy: Location.Accuracy.High, timeInterval: 5000, distanceInterval: 5 },
        onPosition,
      );
    }
    stopTimer = setTimeout(() => void stopSharing(), until - Date.now());
    // Without the background service, the screen stays on while sharing, so the location keeps coming
    if (!backgroundSharing()) activateKeepAwakeAsync('live-location').catch(() => {});
  } catch {
    await stopSharing();
    setShareState({ status: 'off', error: 'failed' });
  }
}

/** Stops sharing and deletes the location on the server (unless a new share follows at once). */
export async function stopSharing({ keepRecord = false, force = false } = {}): Promise<void> {
  const wasSharing = force || shareState.status !== 'off' || !!watcher;
  watcher?.remove();
  watcher = undefined;
  if (wasSharing && backgroundSharing()) {
    await Location.stopLocationUpdatesAsync(BACKGROUND_TASK).catch(() => {});
  }
  if (stopTimer) clearTimeout(stopTimer);
  if (sendTimer) clearTimeout(sendTimer);
  stopTimer = sendTimer = undefined;
  pending = undefined;
  lastSentAt = 0;
  sentOnce = false;
  if (shareState.status !== 'off') setShareState({ status: 'off' });
  if (!wasSharing) return;
  if (!keepRecord) await AsyncStorage.removeItem(SHARING_HERE_KEY).catch(() => {});
  if (!force) deactivateKeepAwake('live-location').catch(() => {});
  if (keepRecord) return;
  const pb = getPb();
  const userId = pb.authStore.record?.id;
  if (userId) await pb.collection(COLLECTION).delete(userId).catch(() => {});
}

// ---- Own position (everyone, only on this device) ----

/** This phone's position while `on`, never sent anywhere. */
export function useOwnPosition(on: boolean): { position?: LatLng; denied: boolean } {
  const [position, setPosition] = useState<LatLng>();
  const [denied, setDenied] = useState(false);
  useEffect(() => {
    if (!on) return;
    let sub: Location.LocationSubscription | undefined;
    let cancelled = false;
    (async () => {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (cancelled) return;
      if (!permission.granted) {
        setDenied(true);
        return;
      }
      setDenied(false);
      const s = await Location.watchPositionAsync(
        { accuracy: Location.Accuracy.Balanced, timeInterval: 5000, distanceInterval: 10 },
        (loc) => setPosition({ lat: loc.coords.latitude, lng: loc.coords.longitude }),
      );
      if (cancelled) s.remove();
      else sub = s;
    })().catch(() => !cancelled && setDenied(true));
    return () => {
      cancelled = true;
      sub?.remove();
    };
  }, [on]);
  return { position: on ? position : undefined, denied: on && denied };
}
