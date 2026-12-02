import type { Order } from '@/types/product';

/** Keep this message plain ASCII so Hubtel bills it as GSM-7. */
export function buildShippedSms(order: Pick<Order, 'id'> & { relay?: { trackingUrl?: string } }): string {
  // A Relay rider has it: the customer's own live tracking link beats a phone call.
  const trackingUrl = order.relay?.trackingUrl;
  if (trackingUrl && /^https:\/\/[\x21-\x7E]+$/.test(trackingUrl) && trackingUrl.length <= 70) {
    return `REDOXDESIGNX: Order RD-${order.id} is on its way with a Relay Dispatch rider. ` +
      `Track it live: ${trackingUrl}`;
  }
  return `REDOXDESIGNX: Order RD-${order.id} has shipped. ` +
    'Please expect a call from our delivery team to arrange delivery. ' +
    `Track: redoxdesignx.com/track-order?ref=RD-${order.id}`;
}
