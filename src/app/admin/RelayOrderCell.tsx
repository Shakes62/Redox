'use client';

import { useState } from 'react';
import { RelayLogo } from '@/components/delivery/RelayLogo';
import { formatCurrency } from '@/lib/format';
import {
  canCancelRelay,
  canRebookRelay,
  formatRelayEta,
  RELAY_STATUS_TEXT,
  type RelayStatus
} from '@/lib/relay-shared';
import type { Order } from '@/types/product';
import styles from './RelayAdmin.module.css';

function tone(status: RelayStatus | undefined) {
  if (status === 'delivered') return 'ok';
  if (status === 'picked_up' || status === 'on_the_way') return 'move';
  if (status === 'failed' || status === 'returned' || status === 'cancelled') return 'bad';
  return 'wait';
}

interface RelayOrderCellProps {
  order: Order;
  onUpdated: (order: Order) => void;
  notify: (message: string, tone: 'success' | 'error') => void;
}

/** Relay Dispatch status and controls inside an order row. */
export function RelayOrderCell({ order, onUpdated, notify }: RelayOrderCellProps) {
  const [busy, setBusy] = useState<string | null>(null);
  const relay = order.relay;
  if (!relay) return null;

  const run = async (action: 'relayDispatch' | 'relayRefresh' | 'relayCancel') => {
    if (action === 'relayCancel' && !window.confirm(`Cancel the Relay rider for #RD-${order.id}?`)) return;
    setBusy(action);
    try {
      const response = await fetch('/api/admin/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, orderId: order.id })
      });
      const data = await response.json().catch(() => null);
      if (data?.order) onUpdated(data.order);
      notify(data?.message || data?.error || 'Relay did not answer.', response.ok ? 'success' : 'error');
    } catch {
      notify('Could not reach the server. Check your connection.', 'error');
    } finally {
      setBusy(null);
    }
  };

  const booked = Boolean(relay.deliveryId);
  const status = relay.status;
  const label = booked ? (status ? RELAY_STATUS_TEXT[status].label : 'Booked') : 'Not booked';
  const eta = formatRelayEta(relay.eta);
  const paid = order.paymentStatus === 'paid';
  const canBook = paid && !['Cancelled', 'Delivered'].includes(order.status) && (!booked || canRebookRelay(status));

  return (
    <div className={styles.cell}>
      <div className={styles.cellTop}>
        <RelayLogo size={12} />
        <span className={styles.status} data-tone={booked ? tone(status) : 'wait'}>{label}</span>
        {relay.urgent && <span className={styles.tag}>Express</span>}
        {relay.test && <span className={styles.tag}>Test</span>}
      </div>
      <div className={styles.meta}>
        {relay.area}
        {relay.ref ? ` · ${relay.ref}` : ''}
        {` · ${formatCurrency(relay.price ?? relay.quotedPrice)}`}
        {relay.rider ? ` · Rider ${relay.rider}` : ''}
        {eta ? ` · ${eta}` : ''}
        {relay.digital ? ` · ${relay.digital}` : ''}
      </div>
      {status === 'failed' && relay.failedReason && <div className={styles.error}>{relay.failedReason}</div>}
      {status === 'delivered' && relay.receivedBy && <div className={styles.meta}>Received by {relay.receivedBy}</div>}
      {!booked && relay.error && <div className={styles.error}>⚠ {relay.error}</div>}
      {!paid && <div className={styles.meta}>Rider is booked once paid.</div>}

      <div className={styles.actions}>
        {canBook && (
          <button className={styles.book} disabled={busy !== null} onClick={() => run('relayDispatch')} type="button">
            {busy === 'relayDispatch' ? 'Booking…' : booked ? 'Book again' : 'Book rider'}
          </button>
        )}
        {booked && (
          <button disabled={busy !== null} onClick={() => run('relayRefresh')} type="button">
            {busy === 'relayRefresh' ? '…' : 'Refresh'}
          </button>
        )}
        {booked && canCancelRelay(status) && (
          <button disabled={busy !== null} onClick={() => run('relayCancel')} type="button">
            {busy === 'relayCancel' ? '…' : 'Cancel rider'}
          </button>
        )}
        {relay.trackingUrl && (
          <a href={relay.trackingUrl} rel="noopener noreferrer" target="_blank">Track ↗</a>
        )}
      </div>
    </div>
  );
}
