import { createHmac, timingSafeEqual } from 'node:crypto';
import { WhatsAppClient } from '@kapso/whatsapp-cloud-api';
import { searchStore } from './store-client.mjs';
import { generateReply } from './ai-provider.mjs';
import { readFile } from 'node:fs/promises';

const webhookSecret = process.env.KAPSO_WEBHOOK_SECRET;
const apiKey = process.env.KAPSO_API_KEY;
const phoneNumberId = process.env.KAPSO_PHONE_NUMBER_ID;
const storeConfig = { storeUrl: process.env.STORE_URL, storeSecret: process.env.STORE_INTEGRATION_SECRET };
const histories = new Map();
const handled = new Map();
const client = apiKey ? new WhatsAppClient({ baseUrl: process.env.KAPSO_BASE_URL || 'https://api.kapso.ai/meta/whatsapp', kapsoApiKey: apiKey }) : null;

const stopWords = new Set('a an and are as at be can do does for from have i in is it me my of on or please the there this to we what which with you your available stock size sizes colour color how much price got any want looking'.split(' '));
function stockSearchTerms(message) {
  return message.toLowerCase().replace(/[^\p{L}\p{N}\s-]/gu, ' ').split(/\s+/)
    .filter(word => word.length > 2 && !stopWords.has(word)).slice(0, 3).join(' ');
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

async function answerMessage(message) {
  const from = message?.from;
  const text = message?.text?.body?.trim();
  if (!from || !text || !client || !phoneNumberId) return;
  const now = Date.now();
  for (const [id, expires] of handled) if (expires < now) handled.delete(id);
  for (const [user, value] of histories) if (value.expires < now) histories.delete(user);
  const id = message.id;
  if (id && handled.has(id)) return;
  if (id) handled.set(id, now + 24 * 60 * 60 * 1000);
  while (handled.size > 10000) handled.delete(handled.keys().next().value);

  try {
    const policies = await readFile(new URL('./policies.md', import.meta.url), 'utf8');
    let products;
    try { products = await searchStore(storeConfig, stockSearchTerms(text), 0); }
    catch { products = { error: 'Live product and stock lookup failed. No product facts are available.' }; }
    const past = histories.get(from)?.messages || [];
    const reply = await generateReply({ message: text, history: past.slice(-8), storeContext: { policies, supportContact: process.env.SUPPORT_CONTACT || 'Not configured', checkout: new URL('/shop', storeConfig.storeUrl).href, products } });
    const next = [...past, { role: 'user', content: text }, { role: 'assistant', content: reply }].slice(-10);
    histories.set(from, { messages: next, expires: now + 24 * 60 * 60 * 1000 });
    await client.messages.sendText({ phoneNumberId, to: from, body: reply });
  } catch (error) {
    console.error('WhatsApp reply failed:', error instanceof Error ? error.message : 'Unknown error');
    try { await client.messages.sendText({ phoneNumberId, to: from, body: `Sorry, I'm having a little trouble right now. Please try again soon${process.env.SUPPORT_CONTACT ? ` or contact ${process.env.SUPPORT_CONTACT}` : ''}.` }); }
    catch { /* Provider will retry on the next customer message. */ }
  }
}

export async function processKapsoWebhook(payload, eventName) {
  if (eventName && eventName !== 'whatsapp.message.received') return;
  if (payload?.phone_number_id && payload.phone_number_id !== phoneNumberId) return;
  for (const event of eventsFrom(payload)) {
    if (event.phone_number_id && event.phone_number_id !== phoneNumberId) continue;
    const message = event.message;
    if (message?.kapso?.direction && message.kapso.direction !== 'inbound') continue;
    if (message?.type !== 'text') continue;
    await answerMessage(message);
  }
}
