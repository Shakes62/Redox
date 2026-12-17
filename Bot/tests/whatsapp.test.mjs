import test from 'node:test';
import assert from 'node:assert/strict';
import { getValidInbound } from '../whatsapp.mjs';

const now = Date.now();
const inbound = (overrides = {}) => ({
  phone_number_id: '1522336220952708',
  message: {
    id: 'wamid.test',
    timestamp: String(Math.floor(now / 1000)),
    type: 'text',
    from: '15551234567',
    text: { body: 'Do you have this in medium?' },
    kapso: { direction: 'inbound' },
  },
  conversation: { phone_number_id: '1522336220952708', phone_number: '15551234567' },
  ...overrides,
});

test('routes a fresh inbound text to the customer number', () => {
  const event = inbound();
  const result = getValidInbound(event, '1522336220952708', '+1 555 824 9204', now);
  assert.deepEqual(result, { message: event.message, recipient: '15551234567' });
});

test('ignores outbound echoes and events with no explicit inbound direction', () => {
  assert.equal(getValidInbound(inbound({ message: { ...inbound().message, kapso: { direction: 'outbound' } } }), '1522336220952708', '15558249204', now), null);
  assert.equal(getValidInbound(inbound({ message: { ...inbound().message, kapso: {} } }), '1522336220952708', '15558249204', now), null);
});

test('ignores the business number, mismatched conversation identity, and wrong phone number ID', () => {
  const ownNumberEvent = inbound({ message: { ...inbound().message, from: '15558249204' }, conversation: { phone_number: '15558249204' } });
  assert.equal(getValidInbound(ownNumberEvent, '1522336220952708', '+1 555 824 9204', now), null);

  const mismatchedIdentityEvent = inbound({ conversation: { phone_number: '15550000000' } });
  assert.equal(getValidInbound(mismatchedIdentityEvent, '1522336220952708', '15558249204', now), null);

  assert.equal(getValidInbound(inbound({ phone_number_id: 'other-number' }), '1522336220952708', '15558249204', now), null);
});

test('ignores stale or timestamp-less events to avoid out-of-window replies', () => {
  const staleMessage = { ...inbound().message, timestamp: String(Math.floor((now - 24 * 60 * 60 * 1000) / 1000)) };
  assert.equal(getValidInbound(inbound({ message: staleMessage }), '1522336220952708', '15558249204', now), null);
  const noTimestampMessage = { ...inbound().message, timestamp: undefined };
  assert.equal(getValidInbound(inbound({ message: noTimestampMessage }), '1522336220952708', '15558249204', now), null);
});
