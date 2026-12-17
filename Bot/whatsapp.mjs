import { createHmac, timingSafeEqual } from 'node:crypto';
import { WhatsAppClient } from '@kapso/whatsapp-cloud-api';
import { searchStore } from './store-client.mjs';
import { generateReply } from './ai-provider.mjs';
import { readFile } from 'node:fs/promises';

const webhookSecret = process.env.KAPSO_WEBHOOK_SECRET;
const apiKey = process.env.KAPSO_API_KEY;
const phoneNumberId = process.env.KAPSO_PHONE_NUMBER_ID;
const businessPhoneNumber = normalizePhone(process.env.KAPSO_BUSINESS_PHONE_NUMBER || '15558249204');
const storeConfig = { storeUrl: process.env.STORE_URL, storeSecret: process.env.STORE_INTEGRATION_SECRET };
const histories = new Map();
const handled = new Map();
const client = apiKey ? new WhatsAppClient({ baseUrl: process.env.KAPSO_BASE_URL || 'https://api.kapso.ai/meta/whatsapp', kapsoApiKey: apiKey }) : null;

const stopWords = new Set('a an and are as at be can do does for from have i in is it me my of on or please the there this to we what which with you your available stock size sizes colour color how much price got any want looking'.split(' '));
const MAX_INBOUND_AGE_MS = 23 * 60 * 60 * 1000;

function normalizePhone(value) {
  return String(value || '').replace(/\D/g, '');
}

function stockSearchTerms(message) {
  return message.toLowerCase().replace(/[^\p{L}\p{N}\s-]/gu, ' ').split(/\s+/)
    .filter(word => word.length > 2 && !stopWords.has(word)).slice(0, 3).join(' ');
}

export function getValidInbound(event, expectedPhoneNumberId, ownPhoneNumber = '', now = Date.now()) {
  const message = event?.message;
  if (!message || message.type !== 'text' || message.kapso?.direction !== 'inbound') return null;
  if (!expectedPhoneNumberId || String(event.phone_number_id || event.conversation?.phone_number_id || '') !== String(expectedPhoneNumberId)) return null;

  const from = normalizePhone(message.from);
  const conversationPhone = normalizePhone(event.conversation?.phone_number);
  if (!from || (conversationPhone && conversationPhone !== from)) return null;
  const own = normalizePhone(ownPhoneNumber);
  if (!own || from === own) return null;

  const timestamp = Number(message.timestamp);
  if (!Number.isFinite(timestamp) || timestamp <= 0) return null;
  const timestampMs = timestamp < 1e12 ? timestamp * 1000 : timestamp;
  if (timestampMs > now + 5 * 60 * 1000 || now - timestampMs > MAX_INBOUND_AGE_MS) return null;

  return { message, recipient: from };
}
function eventsFrom(payload) {
  if (Array.isArray(payload.data)) return payload.data.flatMap(eventsFrom);
  if (payload.message) return [payload];
  if (payload.data?.message) return [payload.data];
  return [];
}

export function verifyKapsoSignature(rawBody, signature, secret = webhookSecret) {
  if (!secret || !/^[a-f\d]{64}$/i.test(signature || '')) return false;
  const expected = createHmac('sha256', secret).update(rawBody).digest();
  const actual = Buffer.from(signature, 'hex');
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

async function answerMessage(message, from) {
  const text = message?.text?.body?.trim();
  if (!from || !text || !client || !phoneNumberId) return;
  const now = Date.now();
  for (const [id, expires] of handled) if (expires < now) handled.delete(id);
  for (const [user, value] of histories) if (value.expires < now) histories.delete(user);
  const id = message.id;
  if (id && handled.has(id)) return;
  if (id) handled.set(id, now + 24 * 60 * 60 * 1000);
  while (handled.size > 10000) handled.delete(handled.keys().next().value);

  let reply;
  try {
    const policies = await readFile(new URL('./policies.md', import.meta.url), 'utf8');
    let products;
    try { products = await searchStore(storeConfig, stockSearchTerms(text), 0); }
    catch { products = { error: 'Live product and stock lookup failed. No product facts are available.' }; }
    const past = histories.get(from)?.messages || [];
    reply = await generateReply({ message: text, history: past.slice(-8), storeContext: { policies, supportContact: process.env.SUPPORT_CONTACT || 'Not configured', checkout: new URL('/shop', storeConfig.storeUrl).href, products } });
    const next = [...past, { role: 'user', content: text }, { role: 'assistant', content: reply }].slice(-10);
    histories.set(from, { messages: next, expires: now + 24 * 60 * 60 * 1000 });
  } catch (error) {
    console.error('WhatsApp reply generation failed:', error instanceof Error ? error.message : 'Unknown error');
    reply = `Sorry, I'm having a little trouble right now. Please try again soon${process.env.SUPPORT_CONTACT ? ` or contact ${process.env.SUPPORT_CONTACT}` : ''}.`;
  }

  try {
    await client.messages.sendText({ phoneNumberId, to: from, body: reply });
  } catch (error) {
    // Never try a second free-form send after a send failure. In particular,
    // WhatsApp rejects all non-template sends after the 24-hour customer window.
    console.error('WhatsApp send failed; no fallback was sent:', error instanceof Error ? error.message : 'Unknown error');
  }
}

export async function processKapsoWebhook(payload, eventName) {
  if (eventName !== 'whatsapp.message.received') return;
  for (const event of eventsFrom(payload)) {
    const inbound = getValidInbound(event, phoneNumberId, businessPhoneNumber);
    if (!inbound) continue;
    await answerMessage(inbound.message, inbound.recipient);
  }
}
