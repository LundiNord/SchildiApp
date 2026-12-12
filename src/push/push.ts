import type PocketBase from 'pocketbase';

import type { PushSettings, PushStatus } from './types';

// Native builds: push notifications only exist in the web app for now (see push.web.ts)

export async function pushStatus(_pb: PocketBase): Promise<PushStatus> {
  return { state: 'unsupported', alle: false };
}

export async function enablePush(_pb: PocketBase, _settings: PushSettings): Promise<void> {}

export async function updatePush(_pb: PocketBase, _settings: Partial<PushSettings>): Promise<void> {}

export async function disablePush(_pb: PocketBase): Promise<void> {}
