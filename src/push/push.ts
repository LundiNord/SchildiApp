import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import type PocketBase from 'pocketbase';
import { Platform } from 'react-native';

import { strings } from '@/i18n';

import { NO_TOPICS, topicsOf, type PushSettings, type PushStatus } from './types';

/** Screens a tapped notification may open: a chat, a programme item, the news, the live map */
const OPENABLE = /^\/(chat|event)\/[A-Za-z0-9]+$|^\/ersti\/news$|^\/tutor\/more$|^\/live$/;

// Native builds: Android gets notifications through Firebase Cloud Messaging, sent by the own
// server's push container. iOS would need Apple's push service (APNs) and is not set up, so
// iPhones use the web app (push.web.ts).

/** The device's token as the server stores it */
const ENDPOINT_PREFIX = 'fcm:';
/** Last token this device registered, to move the subscription when Firebase hands out a new one */
const TOKEN_KEY = 'schildi-app/push-token';
/** Android notification channel; the push container sends with the same id */
export const CHANNEL_ID = 'chat';

/** Android app, but not Expo Go: it can't receive notifications sent to the app's own Firebase project */
export const supported = () =>
  Platform.OS === 'android' && Constants.executionEnvironment !== ExecutionEnvironment.StoreClient;

// Loaded only when needed: Expo Go on Android warns as soon as the module is imported
// eslint-disable-next-line @typescript-eslint/no-require-imports
const notifications = async (): Promise<typeof import('expo-notifications')> => require('expo-notifications');

async function androidOnServer(pb: PocketBase): Promise<boolean> {
  const res = await pb.send<{ android?: boolean }>('/api/schildi/push/key', { method: 'GET' });
  return !!res.android;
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
  if (!(await androidOnServer(pb))) return { state: 'server-off', ...NO_TOPICS };
  const N = await notifications();
  const permission = await N.getPermissionsAsync();
  if (!permission.granted) {
    return { state: permission.canAskAgain ? 'off' : 'denied', ...NO_TOPICS };
  }
  if (!pb.authStore.record) return { state: 'off', ...NO_TOPICS };
  const token = await deviceToken();
  await followTokenChange(pb, token);
  const record = await ownRecord(pb, ENDPOINT_PREFIX + token);
  return record ? { state: 'on', ...topicsOf(record) } : { state: 'off', ...NO_TOPICS };
}

/** Asks for permission (Android 13+), registers with Firebase and tells the server. */
export async function enablePush(pb: PocketBase, settings: PushSettings): Promise<void> {
  const userId = pb.authStore.record?.id;
  if (!userId) throw new Error('not logged in');
  if (!supported() || !(await androidOnServer(pb))) throw new Error('push is off on the server');
  const N = await notifications();
  // Android 8+ shows notifications only in a channel, and 13+ asks once one exists
  await N.setNotificationChannelAsync(CHANNEL_ID, {
    name: strings().push.channel,
    importance: N.AndroidImportance.HIGH,
  });
  const permission = await N.requestPermissionsAsync();
  if (!permission.granted) throw new Error('permission ' + permission.status);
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
  const record = await ownRecord(pb, ENDPOINT_PREFIX + (await deviceToken()));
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
