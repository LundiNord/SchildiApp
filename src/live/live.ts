import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import * as Location from 'expo-location';
import type PocketBase from 'pocketbase';
import { useEffect, useState, useSyncExternalStore } from 'react';

import { getPb } from '@/backend/pb';

import type { LatLng } from './geo';

/**
 * Live locations of tutors (server: pb_migrations/1765401600_live_locations.js).
 * - Tutors share while the app is open, for a time they choose (at most 3 hours). Only the latest
 *   point is on the server; stopping (or the time running out) deletes it.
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

/** Saves the point: the record's id is the tutor's own id, so there is only ever one. */
export async function sendPoint(
  pb: PocketBase,
  userId: string,
  point: { lat: number; lng: number; accuracy?: number | null },
  until: number,
  label: string,
) {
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
    await pb.collection(COLLECTION).create({ id: userId, ...body });
  }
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
    await sendPoint(
      pb,
      userId,
      { lat: loc.coords.latitude, lng: loc.coords.longitude, accuracy: loc.coords.accuracy },
      state.until,
      state.label,
    );
    if (shareState.status !== 'off') {
      setShareState({ status: 'on', until: state.until, label: state.label, lastSent: lastSentAt, accuracy: loc.coords.accuracy ?? undefined });
    }
  } catch {
    // Offline for a moment: the next point tries again
  }
}

function onPosition(loc: Location.LocationObject) {
  pending = loc;
  if (sendTimer) return;
  const wait = Math.max(0, lastSentAt + MIN_SEND_MS - Date.now());
  sendTimer = setTimeout(flush, wait);
}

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
    watcher = await Location.watchPositionAsync(
      { accuracy: Location.Accuracy.High, timeInterval: 5000, distanceInterval: 5 },
      onPosition,
    );
    stopTimer = setTimeout(() => void stopSharing(), until - Date.now());
    // The phone stays awake while sharing (where it can), so the location keeps coming
    activateKeepAwakeAsync('live-location').catch(() => {});
  } catch {
    await stopSharing();
    setShareState({ status: 'off', error: 'failed' });
  }
}

/** Stops sharing and deletes the location on the server (unless a new share follows at once). */
export async function stopSharing({ keepRecord = false } = {}): Promise<void> {
  const wasSharing = shareState.status !== 'off' || !!watcher;
  watcher?.remove();
  watcher = undefined;
  if (stopTimer) clearTimeout(stopTimer);
  if (sendTimer) clearTimeout(sendTimer);
  stopTimer = sendTimer = undefined;
  pending = undefined;
  lastSentAt = 0;
  if (shareState.status !== 'off') setShareState({ status: 'off' });
  if (!wasSharing) return;
  deactivateKeepAwake('live-location').catch(() => {});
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
