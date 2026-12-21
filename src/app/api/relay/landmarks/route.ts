import { NextResponse } from 'next/server';
import { getDeliverySettings } from '@/lib/delivery-settings-db';
import { getRelayLandmarks, isRelayConfigured, RelayError } from '@/lib/relay';
import { rateLimit, requestKey } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const headers = { 'Cache-Control': 'private, no-store' };
  if (!rateLimit(`relay-landmarks:${requestKey(request)}`, 40).allowed) {
    return NextResponse.json({ error: 'Please wait a moment before trying again.' }, { status: 429, headers });
  }
  const area = (new URL(request.url).searchParams.get('area') || '').replace(/\s+/g, ' ').trim();
  if (area.length < 2 || area.length > 80) {
    return NextResponse.json({ error: 'Choose a valid area first.' }, { status: 400, headers });
  }
  try {
    const settings = await getDeliverySettings();
    if (!settings.relay.enabled || !isRelayConfigured()) {
      return NextResponse.json({ error: 'Relay delivery is unavailable.' }, { status: 503, headers });
    }
    return NextResponse.json(await getRelayLandmarks(area), { headers });
  } catch (error) {
    const status = error instanceof RelayError && ['unknown_area', 'outside_accra'].includes(error.code) ? 400 : 503;
    return NextResponse.json({ error: 'Could not load nearby landmarks. Please try again.' }, { status, headers });
  }
}
