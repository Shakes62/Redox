import { after } from 'next/server';
import {
  getDbOrderById,
  listDbActiveRelayOrders,
  listDbRelayOrdersToDispatch,
  setDbOrderStatus,
  updateDbOrderRelay
} from '@/lib/catalog-db';
import { relayAutoBookingOn } from '@/lib/delivery';
import { getDeliverySettings } from '@/lib/delivery-settings-db';
import { parsePublicOrderId } from '@/lib/order-reference';
import {
  cancelRelayDelivery,
  createRelayDelivery,
  getRelayDelivery,
  isRelayConfigured,
  relayKeyMode,
  RelayError
} from '@/lib/relay';
import {
  buildRelayDeliveryBody,
  canCancelRelay,
  canRebookRelay,
  relayIdempotencyKey,
  relayStatusToOrderStatus,
  toRelaySnapshot,
  type RelayApiDelivery
} from '@/lib/relay-shared';
import type { Order } from '@/types/product';

/**
 * Relay Dispatch, end to end, for one order:
 *
 *   paid  →  book a rider (POST /deliveries, keyed by the order number)
 *         →  Relay posts each status change to /api/relay/webhook
 *         →  the order moves Processing → Shipped → Delivered on its own.
 *
 * Every step is safe to repeat. Relay's Idempotency-Key means booking the same
 * order twice returns the delivery it already made, so the payment confirmation,
 * the webhook, the cron sweep and the admin button can all call in here without
 * ever sending two riders.
 */

export interface RelayActionResult {
  ok: boolean;
  message: string;
  order?: Order;
}

function now() {
  return new Date().toISOString();
}

function errorMessage(error: unknown): string {
  if (error instanceof RelayError) return error.message;
  return error instanceof Error ? error.message : 'Relay Dispatch could not be reached.';
}

/**
 * Applies Relay's latest record of a delivery to the order, then moves the
 * order's own status forward to match. Returns the order as it now stands.
 */
export async function applyRelayDelivery(order: Order, delivery: RelayApiDelivery): Promise<Order> {
  const snapshot = toRelaySnapshot(delivery);
  const updated = await updateDbOrderRelay(order.id, { ...snapshot, syncedAt: now() }, {
    deliveryId: delivery.id,
    updatedAt: delivery.updated_at
  });
  // Older than what we already have, or about a delivery this order replaced.
  if (!updated) return order;

  const next = relayStatusToOrderStatus(updated.relay?.status, updated.status);
  if (next) {
    const moved = await setDbOrderStatus(order.id, next);
    if (moved) {
      console.info(`[relay] #RD-${order.id} ${updated.relay?.ref || delivery.id} is ${updated.relay?.status}; order now ${next}.`);
      return moved;
    }
  }
  return updated;
}

/**
 * Books the Relay rider for a paid Relay order. Safe to call any number of times.
 *
 * `rebook` books a fresh delivery when the last one was cancelled or came back
 * to the shop.
 */
export async function dispatchRelayForOrder(
  orderId: number,
  options: { rebook?: boolean } = {}
): Promise<RelayActionResult> {
  if (!isRelayConfigured()) {
    return { ok: false, message: 'Relay Dispatch is not connected. Add RELAY_API_KEY to the server.' };
  }

  const order = await getDbOrderById(orderId);
  if (!order) return { ok: false, message: 'That order no longer exists.' };
  const relay = order.relay;
  if (order.deliveryMethod !== 'relay' || !relay) {
    return { ok: false, order, message: `#RD-${order.id} is not a Relay delivery.` };
  }
  if (order.paymentStatus !== 'paid') {
    return { ok: false, order, message: `#RD-${order.id} is not paid yet. Book the rider once the payment is confirmed.` };
  }
  if (order.status === 'Cancelled' || order.status === 'Delivered') {
    return { ok: false, order, message: `#RD-${order.id} is ${order.status.toLowerCase()}; no rider needed.` };
  }

  if (relay.deliveryId && !(options.rebook && canRebookRelay(relay.status))) {
    return { ok: true, order, message: `#RD-${order.id} is already with Relay (${relay.ref || relay.deliveryId}).` };
  }

  const attempt = relay.deliveryId ? (relay.attempt || 1) + 1 : relay.attempt || 1;
  const attemptedAt = now();

  let delivery: RelayApiDelivery;
  try {
    delivery = await createRelayDelivery(buildRelayDeliveryBody(order), relayIdempotencyKey(order.id, attempt));
  } catch (error) {
    const message = errorMessage(error);
    await updateDbOrderRelay(order.id, { error: message, lastAttemptAt: attemptedAt });
    console.error(`[relay] Could not book a rider for #RD-${order.id}: ${message}`);
    return { ok: false, order: (await getDbOrderById(order.id)) || order, message: `Relay: ${message}` };
  }

  // A rebook replaces the old delivery outright, so the write is unguarded. A
  // first booking is guarded: if a status update for this same delivery beat
  // the response here, the newer status it brought is kept.
  const patch = {
    ...toRelaySnapshot(delivery),
    attempt,
    dispatchedAt: attemptedAt,
    lastAttemptAt: attemptedAt,
    syncedAt: now(),
    error: null
  };
  let updated = attempt > (relay.attempt || 1)
    ? await updateDbOrderRelay(order.id, { ...patch, rider: null, eta: null, failedReason: null, receivedBy: null, updatedAt: delivery.updated_at })
    : await updateDbOrderRelay(order.id, patch, { deliveryId: delivery.id, updatedAt: delivery.updated_at });
  if (!updated) {
    updated = await updateDbOrderRelay(order.id, { attempt, dispatchedAt: attemptedAt, lastAttemptAt: attemptedAt, error: null });
  }

  const current = updated || order;
  const next = relayStatusToOrderStatus(current.relay?.status || 'received', current.status);
  const finalOrder = next ? (await setDbOrderStatus(order.id, next)) || current : current;

  const label = delivery.ref || delivery.id;
  console.info(`[relay] Rider booked for #RD-${order.id}: ${label}${delivery.test ? ' (test)' : ''}, GH₵${delivery.price ?? '?'}.`);
  return {
    ok: true,
    order: finalOrder,
    message: `Rider booked with Relay: ${label}${delivery.test ? ' (test mode, no rider is sent)' : ''}.`
  };
}

/**
 * Books the rider after the response has gone out, when the shop has
 * auto-booking on. Called whenever a payment is confirmed; does nothing for
 * orders that are not Relay deliveries or already have a rider.
 */
export function queueRelayDispatch(order: Order | undefined): void {
  if (!order || order.deliveryMethod !== 'relay' || !order.relay || order.relay.deliveryId) return;
  if (order.paymentStatus !== 'paid' || !isRelayConfigured()) return;

  const task = async () => {
    try {
      // Relay switched off, or auto-booking off: the admin books by hand.
      if (!relayAutoBookingOn(await getDeliverySettings())) return;
      await dispatchRelayForOrder(order.id);
    } catch (error) {
      // The cron sweep and the admin button both retry, so this is never final.
      console.error(`[relay] Auto-booking failed for #RD-${order.id}:`, error);
    }
  };

  try {
    after(task);
  } catch {
    // Outside a request (scripts, tests): just run it.
    void task();
  }
}

/** Pulls Relay's current record for one booked delivery. */
export async function syncRelayOrder(order: Order, timeoutMs = 8_000): Promise<RelayActionResult> {
  const deliveryId = order.relay?.deliveryId;
  if (!deliveryId) return { ok: false, order, message: 'No Relay rider has been booked for this order yet.' };
  try {
    const delivery = await getRelayDelivery(deliveryId, timeoutMs);
    const updated = await applyRelayDelivery(order, delivery);
    return { ok: true, order: updated, message: `Relay ${updated.relay?.ref || deliveryId}: ${updated.relay?.status?.replace(/_/g, ' ') || 'updated'}.` };
  } catch (error) {
    return { ok: false, order, message: `Relay: ${errorMessage(error)}` };
  }
}

/** Cancels the rider. Relay allows it only until the package is picked up. */
export async function cancelRelayForOrder(order: Order, reason?: string): Promise<RelayActionResult> {
  const relay = order.relay;
  if (!relay?.deliveryId) return { ok: false, order, message: 'No Relay rider is booked for this order.' };
  if (!canCancelRelay(relay.status)) {
    return {
      ok: false,
      order,
      message: relay.status === 'cancelled'
        ? 'This Relay delivery is already cancelled.'
        : 'The rider already has the package. Call Relay Dispatch to stop it.'
    };
  }
  try {
    await cancelRelayDelivery(relay.deliveryId, reason);
    const updated = await updateDbOrderRelay(order.id, { status: 'cancelled', syncedAt: now() }, { deliveryId: relay.deliveryId });
    return { ok: true, order: updated || order, message: `Relay rider cancelled (${relay.ref || relay.deliveryId}).` };
  } catch (error) {
    if (error instanceof RelayError && error.code === 'already_picked_up') {
      void syncRelayOrder(order);
      return { ok: false, order, message: 'The rider already has the package. Call Relay Dispatch to stop it.' };
    }
    return { ok: false, order, message: `Relay: ${errorMessage(error)}` };
  }
}

export type RelayWebhookOutcome = 'applied' | 'stale' | 'ignored';

/**
 * Handles one verified status update from Relay. Unknown or foreign deliveries
 * (Relay's "Send test", another shop system on the same account) are ignored.
 */
export async function handleRelayStatusUpdate(delivery: RelayApiDelivery | undefined): Promise<RelayWebhookOutcome> {
  if (!delivery?.id) return 'ignored';
  const orderId = parsePublicOrderId(String(delivery.order_ref || ''));
  if (!orderId) return 'ignored';

  const order = await getDbOrderById(orderId);
  if (!order?.relay || order.deliveryMethod !== 'relay') return 'ignored';

  if (order.relay.deliveryId) {
    if (order.relay.deliveryId !== delivery.id) return 'ignored';
  } else {
    // The "created" update can land before the booking response does. Accept
    // it only when it is unmistakably this order's delivery: paid, and made
    // with the same kind of key (test or live) this server uses.
    const mode = relayKeyMode();
    if (order.paymentStatus !== 'paid') return 'ignored';
    if (mode && typeof delivery.test === 'boolean' && delivery.test !== (mode === 'test')) return 'ignored';
  }

  const updated = await applyRelayDelivery(order, delivery);
  return updated === order ? 'stale' : 'applied';
}

export interface RelaySweepSummary {
  booked: number;
  bookingFailed: number;
  refreshed: number;
}

/**
 * The safety net, run by the scheduled job: books riders for paid orders that
 * never got one, and refreshes deliveries whose status updates may have been
 * missed (for example before the webhook address was saved in Relay).
 */
export async function sweepRelayDeliveries(options: { limit?: number } = {}): Promise<RelaySweepSummary> {
  const summary: RelaySweepSummary = { booked: 0, bookingFailed: 0, refreshed: 0 };
  if (!isRelayConfigured()) return summary;
  const limit = Math.min(Math.max(options.limit ?? 15, 1), 50);

  try {
    // Booking only while Relay is on. Refreshing below always runs, so riders
    // already on the road still reach Delivered after Relay is switched off.
    if (relayAutoBookingOn(await getDeliverySettings())) {
      const waiting = await listDbRelayOrdersToDispatch(limit, new Date(Date.now() - 2 * 60_000).toISOString());
      for (const order of waiting) {
        const result = await dispatchRelayForOrder(order.id);
        if (result.ok) summary.booked += 1;
        else summary.bookingFailed += 1;
      }
    }
  } catch (error) {
    console.error('[relay] Booking sweep failed:', error);
  }

  summary.refreshed = await refreshStaleRelayDeliveries({ limit, staleMs: 5 * 60_000 });

  if (summary.booked || summary.bookingFailed || summary.refreshed) {
    console.info(`[relay] Sweep: ${summary.booked} booked, ${summary.bookingFailed} failed, ${summary.refreshed} refreshed.`);
  }
  return summary;
}

/** Refreshes deliveries on the road that have not heard from Relay for a while. Never throws. */
export async function refreshStaleRelayDeliveries(options: { limit?: number; staleMs?: number } = {}): Promise<number> {
  if (!isRelayConfigured()) return 0;
  try {
    const stale = await listDbActiveRelayOrders(
      options.limit ?? 10,
      new Date(Date.now() - (options.staleMs ?? 5 * 60_000)).toISOString()
    );
    let refreshed = 0;
    for (const order of stale) {
      const result = await syncRelayOrder(order, 6_000);
      if (result.ok) refreshed += 1;
    }
    return refreshed;
  } catch (error) {
    console.error('[relay] Refresh sweep failed:', error);
    return 0;
  }
}
