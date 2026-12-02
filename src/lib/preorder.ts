import { whatsappLink } from './product-display.ts';

/**
 * Pre-order: the coming-soon page's settings and the example numbers its
 * previews show. Nothing here takes money or stores anything yet — the full
 * plan is in docs/PREORDER-PLAN.md.
 */

export const PREORDER_PATH = '/preorder';

/**
 * When pre-order opens, from PREORDER_LAUNCH_AT (ISO 8601, e.g.
 * "2027-01-09T18:00:00Z"). Unset, unreadable or already past: the page shows
 * "date drops soon" instead of a countdown.
 */
export function preorderLaunchAt(): string | null {
  const raw = process.env.PREORDER_LAUNCH_AT?.trim();
  if (!raw) return null;
  const time = Date.parse(raw);
  return Number.isFinite(time) && time > Date.now() ? new Date(time).toISOString() : null;
}

/** "Get first access": a WhatsApp message to the store, so the owner has every number on launch day. */
export const FIRST_ACCESS_LINK = whatsappLink('Hi REDOXDESIGNX, add me to the pre-order first-access list.');

/** Whole cedis for the previews: GH₵190, not GH₵190.00. */
export function cedis(amount: number) {
  return new Intl.NumberFormat('en-GH', {
    style: 'currency',
    currency: 'GHS',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0
  }).format(amount);
}

/* ── Example numbers ─────────────────────────────────────────
   One story across the page: a GH₵240 piece, 30% down (GH₵72), and a crowd
   of 150 that drops the price in two steps. */

/** The batch goes ahead at the goal; every tier after it lowers the price for everyone. */
export const EXAMPLE_GOAL = 50;
export const EXAMPLE_MAX = 150;
/** The crowd is drawn as one dot per person: each tier is a block of 10 columns × 5 rows. */
export const CROWD_ROWS = 5;
export const EXAMPLE_TIERS = [
  { from: 0, price: 240 },
  { from: 50, price: 215 },
  { from: 100, price: 190 }
] as const;

/** The price for this many people. Anything below the first tier (or not a number) gets the starting price. */
export function tierPrice(joined: number) {
  return [...EXAMPLE_TIERS].reverse().find((tier) => joined >= tier.from)?.price ?? EXAMPLE_TIERS[0].price;
}

export function nextTier(joined: number) {
  return EXAMPLE_TIERS.find((tier) => tier.from > joined) ?? null;
}

export const EXAMPLE_PRICE = EXAMPLE_TIERS[0].price;
export const EXAMPLE_DEPOSIT_RATE = 0.3;

export type PayPlan = 'deposit' | 'parts' | 'full';

/** What is paid when, for each plan. The first part is always "today". */
export function payParts(plan: PayPlan, price = EXAMPLE_PRICE) {
  if (plan === 'full') return [{ label: 'Today', amount: price }];
  if (plan === 'parts') {
    const part = Math.round(price / 3);
    return [
      { label: 'Today', amount: part },
      { label: 'Part 2', amount: part },
      { label: 'Part 3', amount: price - part * 2 }
    ];
  }
  const deposit = Math.round(price * EXAMPLE_DEPOSIT_RATE);
  return [
    { label: 'Today', amount: deposit },
    { label: 'When it lands', amount: price - deposit }
  ];
}

/** Colours to vote on. `ink` is the text colour that reads on each one. */
export const EXAMPLE_VOTE = [
  { key: 'sand', label: 'Sand', hex: '#d6c1a1', ink: '#1b1712' },
  { key: 'forest', label: 'Forest', hex: '#2e4a3b', ink: '#f3efe6' },
  { key: 'navy', label: 'Navy', hex: '#1e2a47', ink: '#f3efe6' },
  { key: 'wine', label: 'Wine', hex: '#6d1f30', ink: '#f3efe6' }
] as const;
