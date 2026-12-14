/**
 * Where push notifications stand on this device:
 * - unsupported: no Web Push here (native app builds, old browsers)
 * - needs-install: iPhone/iPad browser tab; push works once the web app is on the home screen
 * - server-off: the server has no push keys set up
 * - denied: the person blocked notifications for the site
 * - off / on: ready, and whether this device is subscribed for the logged-in account
 */
export type PushState = 'unsupported' | 'needs-install' | 'server-off' | 'denied' | 'off' | 'on';

/** What this device is notified about besides groups, direct chats and "Infos" */
export type PushTopics = {
  /** Also messages in the open chat "Alle" */
  alle: boolean;
  /** A reminder 30 minutes before each programme item */
  events: boolean;
  /** New announcements ("Neuigkeiten") */
  news: boolean;
  /** A tutor starts sharing their location */
  live: boolean;
};

/** A UnifiedPush distributor app on the phone, e.g. ntfy */
export type Distributor = { id: string; name: string };

export type PushStatus = { state: PushState } & PushTopics & {
  /** Android app: UnifiedPush distributors to choose from instead of Firebase (phones without Google) */
  distributors?: Distributor[];
  /** When on in the Android app: which way the notifications come */
  via?: 'firebase' | 'unifiedpush';
  /** Name of the distributor app in use */
  distributorName?: string;
};

export type PushSettings = { lang: 'de' | 'en' } & PushTopics;

/** Topics of a device that isn't subscribed */
export const NO_TOPICS: PushTopics = { alle: false, events: false, news: false, live: false };

/** Reads the topics from a push_subscriptions record */
export const topicsOf = (record: { [field: string]: unknown }): PushTopics => ({
  alle: !!record.alle,
  events: !!record.events,
  news: !!record.news,
  live: !!record.live,
});
