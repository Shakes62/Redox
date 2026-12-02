import { NextResponse } from 'next/server';
import { relayWebhookSecret } from '@/lib/relay';
import { handleRelayStatusUpdate } from '@/lib/relay-dispatch';
import type { RelayApiDelivery } from '@/lib/relay-shared';
import { verifyRelaySignature } from '@/lib/relay-signature';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/**
 * Relay Dispatch status updates.
 *
 * In Relay: Businesses → your shop → Status updates, save
 *   https://<your-domain>/api/relay/webhook
 * and put the signing secret it shows (whsec_…) in RELAY_WEBHOOK_SECRET.
 *
 * Every update is signed; anything unsigned, mis-signed or older than five
 * minutes is refused. Relay retries anything that is not a 2xx for 24 hours,
 * and updates can repeat or arrive out of order — the order keeps whichever is
 * newest, so a repeat is harmless.
 */
export async function POST(request: Request) {
  const secret = relayWebhookSecret();
  if (!secret) {
    console.error('[relay] Status update received but RELAY_WEBHOOK_SECRET is not set; refusing it.');
    // 503 so Relay keeps retrying until the secret is configured.
    return NextResponse.json({ error: 'Status updates are not set up on this store yet.' }, { status: 503 });
  }

  // The signature covers the exact bytes Relay sent, so read them before parsing.
  const rawBody = await request.text();
  if (!verifyRelaySignature(rawBody, request.headers.get('dispatch-signature'), secret)) {
    return NextResponse.json({ error: 'Invalid signature.' }, { status: 400 });
  }

  let payload: { event?: string; delivery?: RelayApiDelivery } | null = null;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: 'Invalid JSON.' }, { status: 400 });
  }

  const event = request.headers.get('dispatch-event') || payload?.event || 'unknown';
  try {
    const outcome = await handleRelayStatusUpdate(payload?.delivery);
    if (outcome !== 'ignored') {
      console.info(`[relay] ${event} for ${payload?.delivery?.ref || payload?.delivery?.id}: ${outcome}.`);
    }
    return NextResponse.json({ received: true, outcome });
  } catch (error) {
    // Our database hiccuped: a non-2xx makes Relay try again shortly.
    console.error(`[relay] Could not apply ${event}:`, error);
    return NextResponse.json({ error: 'Could not apply the update. Retry later.' }, { status: 500 });
  }
}
