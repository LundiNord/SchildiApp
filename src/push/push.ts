import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import type PocketBase from 'pocketbase';
import { Platform } from 'react-native';

import { strings } from '@/i18n';

import UnifiedPush from '../../modules/unified-push';
import { NO_TOPICS, topicsOf, type Distributor, type PushSettings, type PushStatus } from './types';

/** Screens a tapped notification may open: a chat, a programme item, the news, the tickets, the tasks, the live map */
const OPENABLE = /^\/(chat|event)\/[A-Za-z0-9]+$|^\/ersti\/(news|tickets)$|^\/tutor\/(more|tasks)$|^\/live$/;

// Native builds: Android gets notifications through Firebase Cloud Messaging, sent by the own
// server's push container. Phones without Google can use UnifiedPush instead: a distributor app
// (e.g. ntfy) hands out a Web Push address, and the native module (modules/unified-push) shows
// the notifications itself. iOS would need Apple's push service (APNs) and is not set up, so
// iPhones use the web app (push.web.ts).

/** The device's token as the server stores it */
const ENDPOINT_PREFIX = 'fcm:';
/** Last token this device registered, to move the subscription when Firebase hands out a new one */
const TOKEN_KEY = 'schildi-app/push-token';
/** Set to 'unifiedpush' while this device gets notifications through UnifiedPush */
const MODE_KEY = 'schildi-app/push-mode';
/** UnifiedPush address last sent to the server, to move the subscription when the distributor hands out a new one */
const UP_ENDPOINT_KEY = 'schildi-app/push-up-endpoint';
const UP_PREFIX = 'up:';
/** Android notification channel; the push container sends with the same id */
const CHANNEL_ID = 'chat';

/** Android app, but not Expo Go: it can't receive notifications sent to the app's own Firebase project */
export const supported = () =>
  Platform.OS === 'android' && Constants.executionEnvironment !== ExecutionEnvironment.StoreClient;

// Loaded only when needed: Expo Go on Android warns as soon as the module is imported
// eslint-disable-next-line @typescript-eslint/no-require-imports
const notifications = async (): Promise<typeof import('expo-notifications')> => require('expo-notifications');

type ServerPush = { android: boolean; unifiedPush: boolean; publicKey: string };

async function serverPush(pb: PocketBase): Promise<ServerPush> {
  const res = await pb.send<{ android?: boolean; unifiedPush?: boolean; publicKey?: string }>('/api/schildi/push/key', {
    method: 'GET',
  });
  return { android: !!res.android, unifiedPush: !!res.unifiedPush, publicKey: res.publicKey ?? '' };
}

/** Distributor apps on this phone, when the server can send through UnifiedPush */
function distributorsFor(server: ServerPush): Distributor[] {
  if (!server.unifiedPush || !UnifiedPush) return [];
  try {
    return UnifiedPush.distributors();
  } catch {
    return [];
  }
}

const usingUnifiedPush = async () => (await AsyncStorage.getItem(MODE_KEY)) === 'unifiedpush';

/** The current UnifiedPush address with keys, as the server stores it */
function unifiedPushEndpoint(): { endpoint: string; p256dh: string; auth: string } | undefined {
  const reg = UnifiedPush?.current();
  if (!reg?.url || !reg.p256dh || !reg.auth) return undefined;
  return { endpoint: UP_PREFIX + reg.url, p256dh: reg.p256dh, auth: reg.auth };
}

/** The distributor may hand out a new address (e.g. after a reinstall): move the subscription along. */
async function followUnifiedPushChange(pb: PocketBase, current: { endpoint: string; p256dh: string; auth: string }) {
  const old = await AsyncStorage.getItem(UP_ENDPOINT_KEY);
  if (!old || old === current.endpoint || !pb.authStore.record) return;
  const record = await ownRecord(pb, old);
  if (record) {
    await pb.collection('push_subscriptions').create({
      user: pb.authStore.record.id,
      ...current,
      lang: record.lang,
      ...topicsOf(record),
    });
    await pb.collection('push_subscriptions').delete(record.id);
  }
  await AsyncStorage.setItem(UP_ENDPOINT_KEY, current.endpoint);
}

async function unifiedPushStatus(pb: PocketBase, distributors: Distributor[]): Promise<PushStatus> {
  const reg = UnifiedPush?.current();
  const current = unifiedPushEndpoint();
  // The distributor app was uninstalled or dropped the registration
  if (!reg?.distributor || !current) {
    const old = await AsyncStorage.getItem(UP_ENDPOINT_KEY);
    const record = old && pb.authStore.record ? await ownRecord(pb, old) : undefined;
    if (record) await pb.collection('push_subscriptions').delete(record.id);
    await AsyncStorage.multiRemove([MODE_KEY, UP_ENDPOINT_KEY]);
    return { state: 'off', ...NO_TOPICS, distributors };
  }
  await followUnifiedPushChange(pb, current);
  const record = await ownRecord(pb, current.endpoint);
  if (!record) return { state: 'off', ...NO_TOPICS, distributors };
  const distributorName = distributors.find((d) => d.id === reg.distributor)?.name ?? reg.distributor;
  return { state: 'on', ...topicsOf(record), distributors, via: 'unifiedpush', distributorName };
}

/** Waits for the distributor to hand out the address (it answers asynchronously) */
async function waitForUnifiedPush(timeoutMs = 20000): Promise<{ endpoint: string; p256dh: string; auth: string }> {
  for (let waited = 0; waited < timeoutMs; waited += 300) {
    const reg = UnifiedPush?.current();
    if (reg?.failed) throw new Error('unifiedpush ' + reg.failed);
    const current = unifiedPushEndpoint();
    if (current) return current;
    await new Promise((resolve) => setTimeout(resolve, 300));
  }
  throw new Error('unifiedpush timeout');
}

async function deviceToken(): Promise<string> {
  const N = await notifications();
  const token = await N.getDevicePushTokenAsync();
  return String(token.data);
}

async function ownRecord(pb: PocketBase, endpoint: string) {
  const list = await pb
    .collection('push_subscriptions')
    .getList(1, 1, { filter: pb.filter('endpoint = {:endpoint}', { endpoint }) });
  return list.items[0];
}

/** Firebase may replace a token (e.g. after the app's data was cleared): move the subscription along. */
async function followTokenChange(pb: PocketBase, token: string) {
  const old = await AsyncStorage.getItem(TOKEN_KEY);
  if (!old || old === token || !pb.authStore.record) return;
  const record = await ownRecord(pb, ENDPOINT_PREFIX + old);
  if (record) {
    await pb.collection('push_subscriptions').create({
      user: pb.authStore.record.id,
      endpoint: ENDPOINT_PREFIX + token,
      lang: record.lang,
      ...topicsOf(record),
    });
    await pb.collection('push_subscriptions').delete(record.id);
  }
  await AsyncStorage.setItem(TOKEN_KEY, token);
}

export async function pushStatus(pb: PocketBase): Promise<PushStatus> {
  if (!supported()) return { state: 'unsupported', ...NO_TOPICS };
  const server = await serverPush(pb);
  const distributors = distributorsFor(server);
  const viaUnifiedPush = await usingUnifiedPush();
  // Still check a UnifiedPush registration whose distributor app is gone, so it gets cleaned up
  if (!server.android && distributors.length === 0 && !viaUnifiedPush) return { state: 'server-off', ...NO_TOPICS };
  const N = await notifications();
  const permission = await N.getPermissionsAsync();
  if (!permission.granted) {
    return { state: permission.canAskAgain ? 'off' : 'denied', ...NO_TOPICS, distributors };
  }
  if (!pb.authStore.record) return { state: 'off', ...NO_TOPICS, distributors };
  if (viaUnifiedPush) return unifiedPushStatus(pb, distributors);
  if (!server.android) return { state: distributors.length ? 'off' : 'server-off', ...NO_TOPICS, distributors };
  let token: string;
  try {
    token = await deviceToken();
  } catch {
    // No Google Play services on this phone: only UnifiedPush can work
    return { state: 'off', ...NO_TOPICS, distributors };
  }
  await followTokenChange(pb, token);
  const record = await ownRecord(pb, ENDPOINT_PREFIX + token);
  return record
    ? { state: 'on', ...topicsOf(record), distributors, via: 'firebase' }
    : { state: 'off', ...NO_TOPICS, distributors };
}

/**
 * Asks for permission (Android 13+), registers with Firebase, or with the given UnifiedPush
 * distributor app, and tells the server.
 */
export async function enablePush(pb: PocketBase, settings: PushSettings, distributor?: string): Promise<void> {
  const userId = pb.authStore.record?.id;
  if (!userId) throw new Error('not logged in');
  if (!supported()) throw new Error('push is off on the server');
  const server = await serverPush(pb);
  if (distributor ? !server.unifiedPush || !UnifiedPush : !server.android) throw new Error('push is off on the server');
  const N = await notifications();
  // Android 8+ shows notifications only in a channel, and 13+ asks once one exists
  await N.setNotificationChannelAsync(CHANNEL_ID, {
    name: strings().push.channel,
    importance: N.AndroidImportance.HIGH,
  });
  const permission = await N.requestPermissionsAsync();
  if (!permission.granted) throw new Error('permission ' + permission.status);
  if (distributor && UnifiedPush) {
    // Taps open schildi://chat/<id>, which Expo Router turns into the screen
    await UnifiedPush.register(distributor, server.publicKey || null, String(Constants.expoConfig?.scheme ?? 'schildi'));
    const current = await waitForUnifiedPush();
    await pb.collection('push_subscriptions').create({ user: userId, ...current, ...settings });
    await AsyncStorage.multiSet([
      [MODE_KEY, 'unifiedpush'],
      [UP_ENDPOINT_KEY, current.endpoint],
    ]);
    return;
  }
  const token = await deviceToken();
  await pb.collection('push_subscriptions').create({
    user: userId,
    endpoint: ENDPOINT_PREFIX + token,
    lang: settings.lang,
    alle: settings.alle,
    events: settings.events,
    news: settings.news,
    live: settings.live,
  });
  await AsyncStorage.setItem(TOKEN_KEY, token);
}

/** Changes language or the topics of this device's subscription. */
export async function updatePush(pb: PocketBase, settings: Partial<PushSettings>): Promise<void> {
  if (!supported() || !pb.authStore.record) return;
  const N = await notifications();
  if (!(await N.getPermissionsAsync()).granted) return;
  const endpoint = (await usingUnifiedPush())
    ? await AsyncStorage.getItem(UP_ENDPOINT_KEY)
    : ENDPOINT_PREFIX + (await deviceToken());
  const record = endpoint ? await ownRecord(pb, endpoint) : undefined;
  if (record) await pb.collection('push_subscriptions').update(record.id, settings);
  if (settings.lang) {
    // The channel's name in the phone's settings follows the app's language
    await N.setNotificationChannelAsync(CHANNEL_ID, {
      name: strings().push.channel,
      importance: N.AndroidImportance.HIGH,
    });
  }
}

/** Stops notifications on this device: removes the server's record (the token itself stays harmless). */
export async function disablePush(pb: PocketBase): Promise<void> {
  if (!supported() || !pb.authStore.record) return;
  if (await usingUnifiedPush()) {
    const endpoint = await AsyncStorage.getItem(UP_ENDPOINT_KEY);
    const record = endpoint ? await ownRecord(pb, endpoint) : undefined;
    if (record) await pb.collection('push_subscriptions').delete(record.id);
    await AsyncStorage.multiRemove([MODE_KEY, UP_ENDPOINT_KEY]);
    await UnifiedPush?.unregister();
    return;
  }
  const token = await AsyncStorage.getItem(TOKEN_KEY);
  if (!token) return;
  const record = await ownRecord(pb, ENDPOINT_PREFIX + token);
  if (record) await pb.collection('push_subscriptions').delete(record.id);
}

/** Opens the chat of a tapped notification, also when the tap started the app. Returns a cleanup. */
export function openTappedNotifications(open: (path: string) => void): () => void {
  if (!supported()) return () => {};
  let stop: (() => void) | undefined;
  let cancelled = false;
  notifications().then((N) => {
    if (cancelled) return;
    N.setNotificationHandler({
      // Shown while the app is open too: the chat list doesn't say which chat has news
      handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
      }),
    });
    const handle = (response: { notification: { request: { content: { data?: unknown } } } } | null) => {
      const path = (response?.notification.request.content.data as { path?: unknown } | undefined)?.path;
      if (typeof path === 'string' && OPENABLE.test(path)) open(path);
    };
    const first = N.getLastNotificationResponse();
    if (first) {
      handle(first);
      N.clearLastNotificationResponse();
    }
    const sub = N.addNotificationResponseReceivedListener(handle);
    stop = () => sub.remove();
  });
  return () => {
    cancelled = true;
    stop?.();
  };
}
