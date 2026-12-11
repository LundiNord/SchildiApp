import AsyncStorage from '@react-native-async-storage/async-storage';
import PocketBase, { AsyncAuthStore } from 'pocketbase';
import { Platform } from 'react-native';
import EventSource from 'react-native-sse';

/**
 * Server URL, baked in at build time. Leave EXPO_PUBLIC_PB_URL unset to run the app in
 * local demo mode, where everything is stored on the device only.
 */
export const PB_URL = process.env.EXPO_PUBLIC_PB_URL?.replace(/\/$/, '') || undefined;
export const isRemote = !!PB_URL;

// Realtime uses Server-Sent Events, which React Native lacks
if (Platform.OS !== 'web' && typeof (globalThis as { EventSource?: unknown }).EventSource === 'undefined') {
  (globalThis as { EventSource?: unknown }).EventSource = EventSource;
}

let client: PocketBase | undefined;
let initialAuth: Promise<string | null> | undefined;

export function getPb(): PocketBase {
  if (!PB_URL) throw new Error('No PocketBase URL configured');
  if (!client) {
    initialAuth = AsyncStorage.getItem('schildi-app/pb-auth');
    const store = new AsyncAuthStore({
      save: async (serialized) => AsyncStorage.setItem('schildi-app/pb-auth', serialized),
      clear: async () => AsyncStorage.removeItem('schildi-app/pb-auth'),
      initial: initialAuth,
    });
    client = new PocketBase(PB_URL, store);
    // Several screens load the same lists; don't cancel duplicate requests
    client.autoCancellation(false);
  }
  return client;
}

/** Resolves once the login saved on this device has been loaded into the client. */
export async function whenAuthLoaded() {
  getPb();
  await initialAuth?.catch(() => null);
  await new Promise((resolve) => setTimeout(resolve, 0));
}
