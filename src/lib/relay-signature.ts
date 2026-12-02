import crypto from 'node:crypto';

/** Status updates older than this are refused, so a captured one cannot be replayed. */
export const RELAY_SIGNATURE_TOLERANCE_SECONDS = 300;

/**
 * Checks a Relay status update really came from Relay.
 *
 * `Dispatch-Signature: t=<unix seconds>,v1=<hex>` where v1 is HMAC-SHA256 of
 * "<t>.<raw body>", keyed with the whole signing secret (including `whsec_`).
 * The raw body must be the exact bytes received, before any JSON parsing.
 */
export function verifyRelaySignature(
  rawBody: string,
  header: string | null | undefined,
  secret: string,
  nowSeconds = Date.now() / 1000,
  toleranceSeconds = RELAY_SIGNATURE_TOLERANCE_SECONDS
): boolean {
  if (!header || !secret) return false;

  let timestamp = 0;
  const signatures: string[] = [];
  for (const part of header.split(',')) {
    const index = part.indexOf('=');
    if (index < 1) continue;
    const key = part.slice(0, index).trim();
    const value = part.slice(index + 1).trim();
    if (key === 't') timestamp = Number(value);
    else if (key === 'v1' && value) signatures.push(value);
  }

  if (!Number.isFinite(timestamp) || timestamp <= 0 || signatures.length === 0) return false;
  if (Math.abs(nowSeconds - timestamp) > toleranceSeconds) return false;

  const expected = Buffer.from(
    crypto.createHmac('sha256', secret).update(`${timestamp}.${rawBody}`).digest('hex')
  );
  return signatures.some((signature) => {
    const given = Buffer.from(signature);
    return given.length === expected.length && crypto.timingSafeEqual(given, expected);
  });
}

/** Builds a header the way Relay does. Used by tests and the admin "check" tool. */
export function signRelayPayload(rawBody: string, secret: string, timestamp = Math.floor(Date.now() / 1000)): string {
  const v1 = crypto.createHmac('sha256', secret).update(`${timestamp}.${rawBody}`).digest('hex');
  return `t=${timestamp},v1=${v1}`;
}
