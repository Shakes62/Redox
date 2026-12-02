'use client';

import { useEffect, useRef, useState, type CSSProperties } from 'react';
import {
  CROWD_ROWS,
  EXAMPLE_MAX,
  EXAMPLE_PRICE,
  EXAMPLE_TIERS,
  EXAMPLE_VOTE,
  cedis,
  nextTier,
  payParts,
  tierPrice,
  type PayPlan
} from '@/lib/preorder';
import { Garment } from './Garment';
import { useInView, useReducedMotion } from './hooks';
import styles from './Preorder.module.css';

/* ── The crowd: more people in, lower price ───────────────── */

const DROP_START = 64;

/**
 * One dot per person, in three blocks — one per price. Drag and the crowd
 * fills, block by block, and the price falls with it. On first sight it
 * counts itself up once so it's obvious it moves.
 */
export function PriceDropDemo() {
  const [ref, inView] = useInView<HTMLDivElement>(0.35);
  const reduced = useReducedMotion();
  const [joined, setJoined] = useState(DROP_START);
  const [touched, setTouched] = useState(false);
  const played = useRef(false);

  useEffect(() => {
    if (!inView || touched || reduced || played.current) return;
    let frame = 0;
    // Timed from the first frame: a frame's timestamp can be earlier than performance.now().
    let start: number | null = null;
    const step = (time: number) => {
      start ??= time;
      const progress = Math.min(Math.max((time - start) / 1800, 0), 1);
      setJoined(Math.round((1 - (1 - progress) ** 3) * DROP_START));
      if (progress < 1) frame = requestAnimationFrame(step);
      else played.current = true;
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [inView, touched, reduced]);

  const price = tierPrice(joined);
  const next = nextTier(joined);

  return (
    <div className={styles.crowd} ref={ref}>
      <div className={styles.crowdReadout}>
        <p className={styles.crowdPrice}>
          <span className={styles.pricePop} key={price}>
            {cedis(price)}
          </span>
          {price < EXAMPLE_PRICE ? <s>{cedis(EXAMPLE_PRICE)}</s> : null}
        </p>
        <p className={styles.crowdCount}>
          <strong>{joined}</strong>
          <span>{joined === 1 ? 'person in' : 'people in'}</span>
        </p>
      </div>

      <div aria-hidden="true" className={styles.crowdBlocks}>
        {EXAMPLE_TIERS.map((tier, index) => {
          const size = (EXAMPLE_TIERS[index + 1]?.from ?? EXAMPLE_MAX) - tier.from;
          const last = tier.from + size - 1;
          return (
            <div className={`${styles.crowdBlock} ${price === tier.price ? styles.crowdBlockNow : ''}`} key={tier.from}>
              <div className={styles.crowdBlockHead}>
                <span>{index === EXAMPLE_TIERS.length - 1 ? `${tier.from}+` : `${Math.max(1, tier.from)}–${last}`}</span>
                <strong>{cedis(tier.price)}</strong>
              </div>
              <div className={styles.crowdDots} style={{ '--rows': CROWD_ROWS } as CSSProperties}>
                {Array.from({ length: size }, (_, dot) => (
                  <i className={tier.from + dot < joined ? styles.dotOn : undefined} key={dot} />
                ))}
              </div>
            </div>
          );
        })}
      </div>

      <input
        aria-label="People in the batch"
        aria-valuetext={`${joined} people, ${cedis(price)} each`}
        className={styles.crowdRange}
        max={EXAMPLE_MAX}
        min={0}
        onChange={(event) => {
          setTouched(true);
          setJoined(Number(event.target.value));
        }}
        style={{ '--pct': `calc(14px + (100% - 28px) * ${joined / EXAMPLE_MAX})` } as CSSProperties}
        type="range"
        value={joined}
      />

      <div className={styles.crowdFoot}>
        <span>Drag to add people</span>
        <span>
          {next ? `${next.from - joined} more and it drops to ${cedis(next.price)}.` : 'Lowest price. Everyone pays it.'}
        </span>
      </div>
    </div>
  );
}

/* ── Pay a part ───────────────────────────────────────────── */

const PLANS: { key: PayPlan; label: string; note: string }[] = [
  { key: 'deposit', label: '30% now', note: 'The rest when it lands.' },
  { key: 'parts', label: '3 parts', note: 'All paid before it lands.' },
  { key: 'full', label: 'In full', note: 'Nothing to pay later.' }
];

/** The same GH₵240 cut three ways: the width of each piece is its share. */
export function PayPlanDemo() {
  const [plan, setPlan] = useState<PayPlan>('deposit');
  const parts = payParts(plan);
  const current = PLANS.find((item) => item.key === plan)!;

  return (
    <div className={styles.pay}>
      <div aria-label="How to pay" className={styles.payTabs} role="group">
        {PLANS.map((item) => (
          <button
            aria-pressed={item.key === plan}
            className={item.key === plan ? styles.payTabOn : undefined}
            key={item.key}
            onClick={() => setPlan(item.key)}
            type="button"
          >
            {item.label}
          </button>
        ))}
      </div>

      <ol className={styles.split}>
        {parts.map((part, index) => (
          <li
            className={index === 0 ? styles.splitToday : undefined}
            key={`${plan}-${part.label}`}
            style={{ flexGrow: part.amount }}
          >
            <strong>{cedis(part.amount)}</strong>
            <span>{part.label}</span>
            <i aria-hidden="true" />
          </li>
        ))}
      </ol>

      <p className={styles.payNote}>
        {current.note} MoMo, card or bank. Example: a {cedis(EXAMPLE_PRICE)} piece.
      </p>
    </div>
  );
}

/* ── You choose what's next ───────────────────────────────── */

/** Four colours, wall to wall. Tap one and it takes the room, with the shirt in it. */
export function VoteDemo() {
  const [pick, setPick] = useState<string | null>(null);
  const chosen = EXAMPLE_VOTE.find((option) => option.key === pick);

  return (
    <>
      <div aria-label="Vote for the next colour" className={styles.palette} role="group">
        {EXAMPLE_VOTE.map((option) => {
          const on = option.key === pick;
          return (
            <button
              aria-pressed={on}
              className={`${styles.swatchPanel} ${on ? styles.swatchPanelOn : ''}`}
              key={option.key}
              onClick={() => setPick(on ? null : option.key)}
              style={{ '--swatch': option.hex, '--swatch-ink': option.ink } as CSSProperties}
              type="button"
            >
              <span className={styles.swatchCode}>{option.hex.toUpperCase()}</span>
              <Garment className={styles.swatchGarment} kind="tee" />
              <span className={styles.swatchName}>{option.label}</span>
            </button>
          );
        })}
      </div>
      <p aria-live="polite" className={styles.voteNote}>
        {chosen ? `${chosen.label}. Voting opens at launch.` : 'Tap the colour you want next.'}
      </p>
    </>
  );
}
