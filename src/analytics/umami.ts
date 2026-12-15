/**
 * Umami analytics (cookieless, on our own server), only when both variables are set at build time.
 * - Web: scripts/finish-web-build.mjs adds Umami's script tag with automatic tracking off;
 *   useUmamiScreenViews() counts each screen through it, so URLs with ids, sign-up codes or
 *   reset tokens never reach Umami.
 * - Android/iOS: useUmamiScreenViews() sends each screen view to Umami's /api/send.
 * This module also tells the privacy policy whether (and where) analytics are on.
 */
import Constants from 'expo-constants';
import { getLocales } from 'expo-localization';
import { usePathname, useSegments } from 'expo-router';
import { useEffect } from 'react';
import { Dimensions, Platform } from 'react-native';

/** Builds the tracker script's address: a bare server URL gets "/script.js", a URL to a .js file stays. */
export function umamiScriptUrl(url: string | undefined): string | undefined {
  const base = url?.trim().replace(/\/+$/, '');
  if (!base) return undefined;
  return /\.js$/i.test(base) ? base : `${base}/script.js`;
}

/** Umami's collect endpoint, next to the script (the same rule Umami's own tracker uses). */
export function umamiSendUrl(scriptUrl: string): string {
  return `${scriptUrl.slice(0, scriptUrl.lastIndexOf('/'))}/api/send`;
}

const scriptUrl = umamiScriptUrl(process.env.EXPO_PUBLIC_UMAMI_URL);
const websiteId = process.env.EXPO_PUBLIC_UMAMI_WEBSITE_ID?.trim();
const enabled = Boolean(scriptUrl && websiteId);

/** Host name of the Umami server (e.g. "stats.example.org"), or undefined when analytics are off. */
export const UMAMI_HOST: string | undefined = enabled ? new URL(scriptUrl!).host : undefined;

/**
 * Screen name without ids: the route pattern, e.g. "/chat/[id]" instead of "/chat/k3j2…", so the
 * statistics never contain chat, event or account ids. Route groups like "(tabs)" are left out.
 */
export function screenName(segments: string[]): string {
  return '/' + segments.filter((s) => !/^\(.*\)$/.test(s)).join('/');
}

/** The request body Umami expects for a page view */
export function screenViewPayload(website: string, screen: string, info: { language: string; size: string }) {
  return {
    type: 'event',
    payload: {
      website,
      hostname: `app-${Platform.OS}`,
      url: screen,
      title: screen,
      language: info.language,
      screen: info.size,
      referrer: '',
    },
  };
}

/** A browser-like User-Agent, so Umami can tell the OS and doesn't drop the request as a bot */
function userAgent() {
  const version = Constants.expoConfig?.version ?? '0';
  if (Platform.OS === 'android') {
    const release = (Platform.constants as { Release?: string }).Release ?? '';
    return `Mozilla/5.0 (Linux; Android ${release}) SchildiApp/${version} Mobile`;
  }
  return `Mozilla/5.0 (iPhone; CPU iPhone OS ${String(Platform.Version).replace(/\./g, '_')} like Mac OS X) SchildiApp/${version} Mobile`;
}

async function sendScreenView(screen: string) {
  const { width, height } = Dimensions.get('screen');
  const body = screenViewPayload(websiteId!, screen, {
    language: getLocales()[0]?.languageTag ?? '',
    size: `${Math.round(width)}x${Math.round(height)}`,
  });
  try {
    await fetch(umamiSendUrl(scriptUrl!), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'User-Agent': userAgent() },
      body: JSON.stringify(body),
    });
  } catch {
    // Statistics are optional: offline or server down just means this view isn't counted
  }
}

type Props = Record<string, unknown>;

/**
 * Web: what the tracker sends for a screen view. The route pattern replaces the real URL and
 * title, and the referrer is cut down to its origin (another site's page address may carry
 * anything; our own previous page is already known from the screen before).
 */
export function webScreenViewProps(props: Props, screen: string): Props {
  let referrer = '';
  try {
    if (typeof props.referrer === 'string' && props.referrer) referrer = new URL(props.referrer).origin;
  } catch {
    // not a URL: leave it out
  }
  return { ...props, url: screen, title: screen, referrer };
}

type UmamiTracker = { track: (fn: (props: Props) => Props) => void };

function webScreenView(screen: string) {
  const w = window as unknown as { umami?: UmamiTracker };
  const send = () => w.umami?.track((props) => webScreenViewProps(props, screen));
  if (w.umami) return send();
  // The deferred script hasn't loaded yet (first screen): count once it has
  document.querySelector('script[data-website-id]')?.addEventListener('load', send, { once: true });
}

/** Counts each screen view as its route pattern (no-op when analytics are off). */
export function useUmamiScreenViews() {
  const pathname = usePathname();
  const segments = useSegments();
  const screen = screenName(segments);
  useEffect(() => {
    if (!enabled) return;
    if (Platform.OS === 'web') webScreenView(screen);
    else void sendScreenView(screen);
    // pathname: also count moving between two screens of the same pattern, e.g. two chats
  }, [screen, pathname]);
}
