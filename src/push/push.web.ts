import Constants from 'expo-constants';
import type PocketBase from 'pocketbase';

import { NO_TOPICS, topicsOf, type PushSettings, type PushStatus } from './types';

/** Path the web app is served from, e.g. "/SchildiApp" on GitHub Pages (see app.config.js) */
const BASE = String((Constants.expoConfig?.experiments as { baseUrl?: string } | undefined)?.baseUrl ?? '').replace(
  /\/$/,
  '',
);

const supported = () =>
  typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

/** iPhone or iPad in a browser tab: Safari only offers push to web apps on the home screen. */
const iosTab = () =>
  typeof navigator !== 'undefined' &&
  (/iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) &&
  !(navigator as { standalone?: boolean }).standalone &&
  !window.matchMedia?.('(display-mode: standalone)').matches;

/** The browser expects the key as bytes; the server hands it out as URL-safe base64. */
export function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const padded = base64url.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (base64url.length % 4)) % 4);
  const raw = atob(padded);
  const bytes = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

async function serverKey(pb: PocketBase): Promise<string> {
  const res = await pb.send<{ publicKey?: string }>('/api/schildi/push/key', { method: 'GET' });
  return res.publicKey ?? '';
}

async function registration() {
  return navigator.serviceWorker.register(`${BASE}/sw.js`, { scope: `${BASE}/` });
}

async function currentSubscription() {
  const reg = await navigator.serviceWorker.getRegistration(`${BASE}/`);
  return (await reg?.pushManager.getSubscription()) ?? null;
}

/** This account's record for the browser's subscription, if any */
async function ownRecord(pb: PocketBase, endpoint: string) {
  const list = await pb
    .collection('push_subscriptions')
    .getList(1, 1, { filter: pb.filter('endpoint = {:endpoint}', { endpoint }) });
  return list.items[0];
}

export async function pushStatus(pb: PocketBase): Promise<PushStatus> {
  if (!supported()) return { state: iosTab() ? 'needs-install' : 'unsupported', ...NO_TOPICS };
  if (!(await serverKey(pb))) return { state: 'server-off', ...NO_TOPICS };
  if (Notification.permission === 'denied') return { state: 'denied', ...NO_TOPICS };
  const sub = await currentSubscription();
  const record = sub && pb.authStore.record ? await ownRecord(pb, sub.endpoint) : undefined;
  return record ? { state: 'on', ...topicsOf(record) } : { state: 'off', ...NO_TOPICS };
}

/** Asks for permission, subscribes this browser and tells the server. */
export async function enablePush(pb: PocketBase, settings: PushSettings): Promise<void> {
  const userId = pb.authStore.record?.id;
  if (!userId) throw new Error('not logged in');
  const key = await serverKey(pb);
  if (!key) throw new Error('push is off on the server');
  // Must come straight from the tap, so ask before anything slow
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') throw new Error('permission ' + permission);
  const reg = await registration();
  await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  // A subscription made with an old server key can't be used any more
  if (sub && sub.options.applicationServerKey) {
    const old = new Uint8Array(sub.options.applicationServerKey);
    const now = keyBytes(key);
    if (old.length !== now.length || old.some((b, i) => b !== now[i])) {
      await sub.unsubscribe();
      sub = null;
    }
  }
  sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(key) });
  const json = sub.toJSON();
  await pb.collection('push_subscriptions').create({
    user: userId,
    endpoint: sub.endpoint,
    p256dh: json.keys?.p256dh,
    auth: json.keys?.auth,
    lang: settings.lang,
    alle: settings.alle,
    events: settings.events,
    news: settings.news,
    live: settings.live,
  });
}

/** Changes language or the topics of this browser's subscription. */
export async function updatePush(pb: PocketBase, settings: Partial<PushSettings>): Promise<void> {
  if (!supported()) return;
  const sub = await currentSubscription();
  const record = sub && pb.authStore.record ? await ownRecord(pb, sub.endpoint) : undefined;
  if (record) await pb.collection('push_subscriptions').update(record.id, settings);
}

/** Stops notifications on this browser: removes the server's record and the subscription itself. */
export async function disablePush(pb: PocketBase): Promise<void> {
  if (!supported()) return;
  const sub = await currentSubscription();
  if (!sub) return;
  try {
    const record = pb.authStore.record ? await ownRecord(pb, sub.endpoint) : undefined;
    if (record) await pb.collection('push_subscriptions').delete(record.id);
  } finally {
    await sub.unsubscribe();
  }
}

/** The service worker opens tapped notifications itself (public/sw.js). */
export function openTappedNotifications(_open: (path: string) => void): () => void {
  return () => {};
}
