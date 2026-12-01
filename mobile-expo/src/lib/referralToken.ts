/**
 * Reads an agent's referral token out of whatever the QR code actually holds.
 *
 * The codes in circulation encode the deep link `recruitment://register?ref=…`,
 * but agents print things from whatever tool is to hand, so a plain token or an
 * https link with the same query parameter are both accepted. Anything else is
 * rejected rather than guessed at — attributing a registration to the wrong
 * agent is worse than asking someone to scan again.
 */
export function parseReferralToken(scanned: string): string | null {
  const value = scanned.trim();
  if (!value) return null;

  const fromQuery = value.match(/[?&]ref=([^&\s]+)/i);
  if (fromQuery) return decodeURIComponent(fromQuery[1]);

  // A bare token: what the dashboard prints under the code, 24 URL-safe chars.
  if (/^[A-Za-z0-9_-]{16,64}$/.test(value)) return value;

  return null;
}
