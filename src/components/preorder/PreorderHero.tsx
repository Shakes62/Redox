'use client';

import { useEffect, useState, type CSSProperties } from 'react';
import { ArrowDownIcon } from '@/components/ui/Icons';
import {
  EXAMPLE_GOAL,
  EXAMPLE_MAX,
  EXAMPLE_PRICE,
  EXAMPLE_TIERS,
  FIRST_ACCESS_LINK,
  cedis,
  nextTier,
  tierPrice
} from '@/lib/preorder';
import { Garment, type GarmentKind } from './Garment';
import { useInView, useReducedMotion, useTicker } from './hooks';
import styles from './Preorder.module.css';

const SHAPES: GarmentKind[] = ['hoodie', 'tee', 'cap'];
/** Where the meter rests when nothing moves: past the goal, one drop in. */
const RESTING = 64;
const RUN_MS = 6500;
const HOLD_MS = 2600;
const TARGET = 122;

/** Eight copies: the tape scrolls by half its length, so both halves must match. */
const tape = (word: string) => Array.from({ length: 8 }, () => `${word} · `).join('');

export function PreorderHero({ launchAt }: { launchAt: string | null }) {
  return (
    <section aria-labelledby="preorder-title" className={styles.hero}>
      <div aria-hidden="true" className={styles.heroGlow} />

      <div className={styles.heroCopy}>
        <h1 className={styles.heroTitle} id="preorder-title">
          <span className={styles.heroLine}>Yours</span>{' '}
          <span className={styles.heroLine}>before</span>{' '}
          <span className={styles.heroLine}>it&rsquo;s</span>{' '}
          <span className={styles.heroLine}>
            <mark className={styles.heroMark}>made.</mark>
          </span>
        </h1>
        <p className={styles.heroLead}>Reserve new pieces. Pay a part now. Get them first.</p>

        <div className={styles.heroCtas}>
          <a className={styles.ctaPrimary} href={FIRST_ACCESS_LINK} rel="noopener noreferrer" target="_blank">
            Get first access
          </a>
          <a className={styles.ctaGhost} href="#how">
            How it works <ArrowDownIcon size={18} />
          </a>
        </div>

        <LaunchClock launchAt={launchAt} />
      </div>

      <div className={styles.heroStage}>
        <BatchTicket />
      </div>
    </section>
  );
}

/** A countdown, only once the owner has set a date. Until then the stamp on the ticket says it. */
function LaunchClock({ launchAt }: { launchAt: string | null }) {
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    if (!launchAt) return;
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [launchAt]);

  if (!launchAt) return null;

  const left = now === null ? null : Math.max(0, Date.parse(launchAt) - now);
  if (left === 0) return <p className={styles.clock}>Opening now.</p>;

  const units = [
    ['d', 86_400_000],
    ['h', 3_600_000],
    ['m', 60_000],
    ['s', 1000]
  ] as const;

  return (
    <p aria-label="Time until pre-order opens" className={styles.clock} role="timer">
      <span className={styles.clockLabel}>Opens in</span>
      {units.map(([unit, size], index) => {
        const whole = left === null ? null : Math.floor(left / size);
        const value = whole === null ? '--' : String(index === 0 ? whole : whole % (index === 1 ? 24 : 60)).padStart(2, '0');
        return (
          <span className={styles.clockUnit} key={unit}>
            {value}
            <small>{unit}</small>
          </span>
        );
      })}
    </p>
  );
}

/**
 * The reservation ticket: a piece under wraps, a meter filling as people
 * join and the price stepping down with it. It is the whole idea in one look.
 */
function BatchTicket() {
  const [ref, inView] = useInView<HTMLDivElement>(0.2);
  const reduced = useReducedMotion();
  const playing = inView && !reduced;
  const turn = useTicker(playing, 2600);
  const shape = SHAPES[turn % SHAPES.length];
  const [joined, setJoined] = useState(RESTING);

  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    // Timed from the first frame: a frame's timestamp can be earlier than performance.now().
    let start: number | null = null;
    const step = (time: number) => {
      start ??= time;
      const elapsed = Math.max(time - start, 0) % (RUN_MS + HOLD_MS);
      const progress = Math.min(elapsed / RUN_MS, 1);
      setJoined(Math.round((1 - (1 - progress) ** 3) * TARGET));
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [playing]);

  const price = tierPrice(joined);
  const next = nextTier(joined);
  const unlocked = joined >= EXAMPLE_GOAL;
  const status = !unlocked
    ? `${EXAMPLE_GOAL - joined} more to unlock`
    : next
      ? `Unlocked · ${next.from - joined} more → ${cedis(next.price)}`
      : 'Lowest price unlocked';

  return (
    <div className={styles.ticketWrap} ref={ref}>
      <span aria-hidden="true" className={styles.stamp}>
        Soon
      </span>

      <div
        aria-label="Preview: Batch 01, under wraps. The more people join, the lower the price."
        className={styles.ticket}
        role="img"
      >
        <div className={styles.ticketHead}>
          <span>Batch 01</span>
          <span>REDOXDESIGNX</span>
        </div>

        <div className={styles.ticketArt}>
          {SHAPES.map((kind) => (
            <Garment className={`${styles.ticketGarment} ${kind === shape ? styles.ticketGarmentOn : ''}`} key={kind} kind={kind} />
          ))}
          <span className={styles.tape}>
            <span>{tape('Under wraps')}</span>
          </span>
          <span className={`${styles.tape} ${styles.tapeCross}`}>
            <span>{tape('Pre-order')}</span>
          </span>
        </div>

        <div aria-hidden="true" className={styles.perforation} />

        <div className={styles.ticketStub}>
          <div className={styles.ticketNumbers}>
            <span>
              <small>Joined · Goal {EXAMPLE_GOAL}</small>
              <strong>{joined}</strong>
            </span>
            <span className={styles.ticketPrice}>
              <small>Price · Example</small>
              <strong className={styles.pricePop} key={price}>
                {price < EXAMPLE_PRICE ? <s>{cedis(EXAMPLE_PRICE)}</s> : null}
                {cedis(price)}
              </strong>
            </span>
          </div>

          <div
            className={styles.meter}
            style={{ '--fill': `${(Math.min(joined, EXAMPLE_MAX) / EXAMPLE_MAX) * 100}%` } as CSSProperties}
          >
            <span className={styles.meterFill} />
            {EXAMPLE_TIERS.slice(1).map((tier) => (
              <span
                className={`${styles.meterNotch} ${joined >= tier.from ? styles.meterNotchOn : ''}`}
                key={tier.from}
                style={{ left: `${(tier.from / EXAMPLE_MAX) * 100}%` }}
              />
            ))}
          </div>
          <p className={`${styles.ticketStatus} ${unlocked ? styles.ticketStatusOn : ''}`}>{status}</p>
        </div>
      </div>
    </div>
  );
}
