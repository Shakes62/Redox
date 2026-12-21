import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test, { beforeEach, afterEach } from 'node:test';
import { normalizeDeliverySettings } from '../src/lib/delivery.ts';
import { buildRelayDeliveryBody, parseRelayInfo } from '../src/lib/relay-shared.ts';
import { relayLandmarkSchema } from '../src/lib/order-schema.ts';

const state = globalThis[Symbol.for('redox.landmarkTest')] = {};
const moduleUrl = (source) => `data:text/javascript,${encodeURIComponent(source)}`;
const hooks = registerHooks({ resolve(specifier, context, nextResolve) {
  if (specifier === 'next/server') return { shortCircuit: true, url: moduleUrl('export const NextResponse = { json: (value, init) => Response.json(value, init) };') };
  if (specifier === '@/lib/delivery-settings-db') return { shortCircuit: true, url: moduleUrl('export const getDeliverySettings = async () => globalThis[Symbol.for("redox.landmarkTest")].settings;') };
  if (specifier.startsWith('@/')) return nextResolve(new URL(`../src/${specifier.slice(2)}.ts`, import.meta.url).href, context);
  return nextResolve(specifier, context);
} });
const { getRelayLandmarks, quoteRelay } = await import('../src/lib/relay.ts');
const { quoteDeliveryForCheckout } = await import('../src/lib/checkout-delivery.ts');
const { GET } = await import('../src/app/api/relay/landmarks/route.ts');
hooks.deregister();

const MALL = { name: 'Accra Mall', kind: 'Mall', lat: 5.62218, lng: -0.17326, price: 36, duration_min: 51 };
const selected = { name: MALL.name, lat: MALL.lat, lng: MALL.lng };
const realFetch = globalThis.fetch;
const originalKey = process.env.RELAY_API_KEY;
const originalUrl = process.env.RELAY_API_URL;
beforeEach(() => {
  process.env.RELAY_API_KEY = 'dsp_test_local_landmark_test';
  process.env.RELAY_API_URL = 'https://relay.example/api/v1';
  Object.assign(state, { calls: [], settings: normalizeDeliverySettings({}), landmarks: [MALL], price: 36, status: 200, down: false });
  globalThis.fetch = async (input, init) => {
    state.calls.push({ url: new URL(input), init, body: init.body ? JSON.parse(init.body) : undefined });
    if (state.down) throw new TypeError('fetch failed');
    if (state.status !== 200) return Response.json({ error: { code: 'invalid_key', message: 'Private upstream details' } }, { status: state.status });
    if (String(input).includes('/landmarks')) return Response.json({ landmarks: state.landmarks, attribution: 'OpenStreetMap contributors' });
    return Response.json({ price: state.price, duration_min: 51, zone: 'zone2', dropoff: { area: 'East Legon' } });
  };
});
afterEach(() => {
  globalThis.fetch = realFetch;
  if (originalKey === undefined) delete process.env.RELAY_API_KEY; else process.env.RELAY_API_KEY = originalKey;
  if (originalUrl === undefined) delete process.env.RELAY_API_URL; else process.env.RELAY_API_URL = originalUrl;
});

const request = (query = 'area=East%20Legon') => new Request(`https://redox.example/api/relay/landmarks?${query}`);
const input = () => ({ shippingCity: 'Greater Accra', customerPhone: '0244102290', relayArea: 'East Legon', relayLandmark: selected });

test('landmarks come from the authenticated Relay endpoint, with its coordinates, price and attribution', async () => {
  const response = await GET(request());
  assert.equal(response.status, 200);
  const data = await response.json();
  assert.deepEqual(data.landmarks, [{ ...selected, price: 36, kind: 'Mall', minutes: 51 }]);
  assert.equal(data.attribution, 'OpenStreetMap contributors');
  assert.equal(state.calls[0].url.pathname, '/api/v1/landmarks');
  assert.equal(state.calls[0].url.searchParams.get('area'), 'East Legon');
  assert.match(state.calls[0].init.headers.Authorization, /^Bearer /);
  assert.equal(JSON.stringify(data).includes(process.env.RELAY_API_KEY), false);
  assert.equal(response.headers.get('Cache-Control'), 'private, no-store');
});

test('invalid entries and duplicates cannot enter the landmark picker', async () => {
  state.landmarks = [MALL, MALL, { ...MALL, lat: 100 }, { ...MALL, price: -1 }, { ...MALL, lng: null }, null];
  assert.equal((await getRelayLandmarks('East Legon')).landmarks.length, 1);
  state.landmarks = [{ ...MALL, lat: 100 }];
  await assert.rejects(getRelayLandmarks('East Legon'), /invalid landmarks/);
  state.landmarks = {};
  await assert.rejects(getRelayLandmarks('East Legon'), /landmark list/);
});

test('empty results are distinct from an outage, invalid area, missing key or disabled Relay', async () => {
  state.landmarks = [];
  assert.deepEqual((await (await GET(request())).json()).landmarks, []);
  for (const query of ['', 'area=A', `area=${'A'.repeat(81)}`]) assert.equal((await GET(request(query))).status, 400);
  state.down = true;
  let response = await GET(request());
  assert.equal(response.status, 503);
  assert.match((await response.json()).error, /try again/);
  state.down = false;
  state.status = 401;
  response = await GET(request());
  assert.equal(response.status, 503);
  assert.equal((await response.text()).includes('Private upstream'), false);
  state.settings.relay.enabled = false;
  const before = state.calls.length;
  assert.equal((await GET(request())).status, 503);
  state.settings.relay.enabled = true;
  delete process.env.RELAY_API_KEY;
  assert.equal((await GET(request())).status, 503);
  assert.equal(state.calls.length, before);
});

test('the selected landmark is verified, quoted at its coordinates, saved and sent to the rider', async () => {
  const quote = await quoteDeliveryForCheckout(input(), state.settings);
  assert.equal(quote.method, 'relay');
  assert.equal(quote.fee, 36);
  assert.deepEqual(state.calls.at(-1).body.dropoff, { area: 'East Legon', lat: MALL.lat, lng: MALL.lng });
  assert.deepEqual(quote.relay.landmark, selected);
  const relay = parseRelayInfo(JSON.stringify(quote.relay));
  assert.deepEqual(relay.landmark, selected);
  const body = buildRelayDeliveryBody({ id: 42, customerName: 'Ama', customerPhone: '0244102290', shippingAddress: 'Accra Mall, entrance 2', items: [], totalQuantity: 1, relay });
  assert.deepEqual(body.dropoff, { area: 'East Legon', landmark: 'Accra Mall, entrance 2', lat: MALL.lat, lng: MALL.lng });
});

test('invented or removed landmarks cannot change delivery prices or book an arbitrary spot', async () => {
  const quote = await quoteDeliveryForCheckout({ ...input(), relayLandmark: { ...selected, lat: 5.55 } }, state.settings);
  assert.equal(quote.code, 'relay_landmark_changed');
  assert.equal(quote.status, 409);
  assert.equal(state.calls.some((call) => call.url.pathname.endsWith('/quote')), false);
  assert.equal((await quoteDeliveryForCheckout({ ...input(), relayArea: undefined }, state.settings)).status, 400);
  for (const patch of [{ lat: NaN }, { lng: 181 }, { name: '' }]) assert.equal(relayLandmarkSchema.safeParse({ ...selected, ...patch }).success, false);
  assert.equal(parseRelayInfo({ area: 'Osu', landmark: { ...selected, lat: Infinity } }).landmark, undefined);
});

test('manual directions retain town pricing, while live landmark quote changes are authoritative', async () => {
  state.down = false;
  const town = await quoteDeliveryForCheckout({ ...input(), relayLandmark: undefined }, state.settings);
  assert.equal(town.fee, 36);
  assert.equal(state.calls.length, 1);
  assert.deepEqual(state.calls[0].body.dropoff, { area: 'East Legon' });
  state.price = 39;
  const revised = await quoteDeliveryForCheckout(input(), state.settings);
  assert.equal(revised.fee, 39);
  const express = await quoteRelay({ area: 'East Legon', lat: MALL.lat, lng: MALL.lng, urgent: true });
  assert.equal(express.price, 39);
  assert.equal(state.calls.at(-1).body.urgent, true);
});
