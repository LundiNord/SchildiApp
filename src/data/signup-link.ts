/**
 * Sign-up links for the admins' QR codes (app/admin/signup-qr.tsx): <base>/login?code=<code>.
 * Opening one shows "Neues Konto" with the activation code filled in (app/login.tsx).
 */

/** The link for a code. base is the web app (WEB_APP_URL) or, without one, the app's own link. */
export function signupLink(code: string, base: string) {
  const sep = base.includes('?') ? '&' : '?';
  // An app link like "schildi://login" already names the screen
  const login = /\/login\/?$/.test(base) ? base : `${base.replace(/\/+$/, '')}/login`;
  return `${login}${sep}code=${encodeURIComponent(code)}`;
}

/** The activation code in a scanned sign-up link; undefined for any other QR code. */
export function parseSignupLink(data: string): string | undefined {
  const match = /\/login\/?\?(?:[^#]*&)?code=([^&#]+)/.exec(data.trim());
  if (!match) return undefined;
  try {
    return decodeURIComponent(match[1].replace(/\+/g, ' ')).trim() || undefined;
  } catch {
    return undefined;
  }
}
