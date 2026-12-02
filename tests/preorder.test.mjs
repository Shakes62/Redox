import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CROWD_ROWS,
  EXAMPLE_DEPOSIT_RATE,
  EXAMPLE_MAX,
  EXAMPLE_PRICE,
  EXAMPLE_TIERS,
  EXAMPLE_VOTE,
  nextTier,
  payParts,
  preorderLaunchAt,
  tierPrice
} from '../src/lib/preorder.ts';

test('the example price only goes down as people join', () => {
  assert.equal(tierPrice(0), 240);
  assert.equal(tierPrice(49), 240);
  assert.equal(tierPrice(50), 215);
  assert.equal(tierPrice(99), 215);
  assert.equal(tierPrice(100), 190);
  assert.equal(tierPrice(150), 190);
  for (let joined = 1; joined <= 150; joined++) {
    assert.ok(tierPrice(joined) <= tierPrice(joined - 1), `price rose at ${joined}`);
  }
});

test('a count below zero or not a number still has a price (animation frames can undershoot)', () => {
  assert.equal(tierPrice(-1), EXAMPLE_PRICE);
  assert.equal(tierPrice(Number.NaN), EXAMPLE_PRICE);
});

test('the next drop is the first tier above the count, and none at the bottom price', () => {
  assert.deepEqual(nextTier(10), EXAMPLE_TIERS[1]);
  assert.deepEqual(nextTier(50), EXAMPLE_TIERS[2]);
  assert.equal(nextTier(100), null);
});

test('every pay plan adds up to the price, and today comes first', () => {
  for (const plan of ['deposit', 'parts', 'full']) {
    const parts = payParts(plan);
    assert.equal(parts.reduce((sum, part) => sum + part.amount, 0), EXAMPLE_PRICE, plan);
    assert.equal(parts[0].label, 'Today', plan);
  }
  assert.equal(payParts('deposit')[0].amount, Math.round(EXAMPLE_PRICE * EXAMPLE_DEPOSIT_RATE));
});

test('the crowd draws each price as whole columns of dots', () => {
  const sizes = EXAMPLE_TIERS.map((tier, index) => (EXAMPLE_TIERS[index + 1]?.from ?? EXAMPLE_MAX) - tier.from);
  for (const size of sizes) assert.equal(size, CROWD_ROWS * 10, 'each block is 10 columns');
  assert.equal(sizes.reduce((sum, size) => sum + size, 0), EXAMPLE_MAX);
});

test('every vote colour has readable text on it', () => {
  const luminance = (hex) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  for (const option of EXAMPLE_VOTE) {
    const [hi, lo] = [luminance(option.hex), luminance(option.ink)].sort((a, b) => b - a);
    assert.ok((hi + 0.05) / (lo + 0.05) >= 4.5, `${option.label} text contrast`);
  }
});

test('the launch countdown only runs for a real, future date', () => {
  const saved = process.env.PREORDER_LAUNCH_AT;
  try {
    delete process.env.PREORDER_LAUNCH_AT;
    assert.equal(preorderLaunchAt(), null);
    process.env.PREORDER_LAUNCH_AT = 'not a date';
    assert.equal(preorderLaunchAt(), null);
    process.env.PREORDER_LAUNCH_AT = '2001-01-01T00:00:00Z';
    assert.equal(preorderLaunchAt(), null);
    process.env.PREORDER_LAUNCH_AT = '2999-01-09T18:00:00Z';
    assert.equal(preorderLaunchAt(), '2999-01-09T18:00:00.000Z');
  } finally {
    if (saved === undefined) delete process.env.PREORDER_LAUNCH_AT;
    else process.env.PREORDER_LAUNCH_AT = saved;
  }
});
