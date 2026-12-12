/**
 * Umami web analytics (cookieless), only in the web build and only when both variables are set
 * at build time. The script tag itself is added by scripts/finish-web-build.mjs; this module tells
 * the privacy policy whether (and where) analytics are on.
 */

/** Builds the tracker script's address: a bare server URL gets "/script.js", a URL to a .js file stays. */
export function umamiScriptUrl(url: string | undefined): string | undefined {
  const base = url?.trim().replace(/\/+$/, '');
  if (!base) return undefined;
  return /\.js$/i.test(base) ? base : `${base}/script.js`;
}

const scriptUrl = umamiScriptUrl(process.env.EXPO_PUBLIC_UMAMI_URL);
const websiteId = process.env.EXPO_PUBLIC_UMAMI_WEBSITE_ID?.trim();

/** Host name of the Umami server (e.g. "stats.example.org"), or undefined when analytics are off. */
export const UMAMI_HOST: string | undefined =
  scriptUrl && websiteId ? new URL(scriptUrl).host : undefined;
