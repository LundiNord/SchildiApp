import { requireOptionalNativeModule } from 'expo-modules-core';

/** A distributor app installed on the phone, e.g. ntfy */
export type Distributor = { id: string; name: string };

/** The registration as the native side knows it */
export type Registration = {
  distributor: string | null;
  url: string | null;
  p256dh: string | null;
  auth: string | null;
  /** Why the distributor refused, e.g. NETWORK or VAPID_REQUIRED */
  failed: string | null;
};

type NativeModule = {
  distributors(): Distributor[];
  current(): Registration;
  register(distributor: string, vapid: string | null, scheme: string): Promise<void>;
  unregister(): Promise<void>;
};

/** Only in the Android app (not Expo Go, iOS or the web) */
export default requireOptionalNativeModule<NativeModule>('SchildiUnifiedPush');
