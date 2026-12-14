/**
 * E-mail addresses are stored here shifted by one character ("a" → "b", "@" → "A"), so bots that
 * scan the source on GitHub or the web app's JS bundle for addresses don't find them. The app
 * shows them normally. A plain 'a' + '@' + 'b' wouldn't do: the minifier joins it back together.
 *
 * To add an address: python3 -c "print(''.join(chr(ord(c)+1) for c in 'name@example.org'))"
 */
export function revealEmail(shifted: string): string {
  return Array.from(shifted, (c) => String.fromCharCode(c.charCodeAt(0) - 1)).join('');
}

/** contact@nyxnord.de: privacy contact */
export const PRIVACY_EMAIL = revealEmail('dpoubduAozyopse/ef');
/** tutoren@studierlangsam.de: the tutors */
export const TUTORS_EMAIL = revealEmail('uvupsfoAtuvejfsmbohtbn/ef');
/** kontakt@o-phase.com: the faculty's O-Phase */
export const OPHASE_EMAIL = revealEmail('lpoubluAp.qibtf/dpn');
