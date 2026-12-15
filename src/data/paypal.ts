/**
 * PayPal for tickets: the server's PAYPAL_LINK (server/.env) is the PayPal.Me link of the
 * admins' account. Erstis send the price there and write the ticket code into the note.
 */

/**
 * The link to open for an amount. PayPal.Me links without an amount get it filled in
 * (paypal.me/name/12.50EUR); any other link is opened as it is.
 */
export function paypalUrl(link: string, cents: number): string {
  const match = /^(https:\/\/(?:www\.)?(?:paypal\.me|paypal\.com\/paypalme)\/[^/?#\s]+)\/?$/i.exec(link.trim());
  if (!match || cents <= 0) return link.trim();
  return `${match[1]}/${(cents / 100).toFixed(2)}EUR`;
}
