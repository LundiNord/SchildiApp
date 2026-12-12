/**
 * Where push notifications stand on this device:
 * - unsupported: no Web Push here (native app builds, old browsers)
 * - needs-install: iPhone/iPad browser tab; push works once the web app is on the home screen
 * - server-off: the server has no push keys set up
 * - denied: the person blocked notifications for the site
 * - off / on: ready, and whether this device is subscribed for the logged-in account
 */
export type PushState = 'unsupported' | 'needs-install' | 'server-off' | 'denied' | 'off' | 'on';

export type PushStatus = { state: PushState; /** Also for the open chat "Alle" */ alle: boolean };

export type PushSettings = { lang: 'de' | 'en'; alle: boolean };
