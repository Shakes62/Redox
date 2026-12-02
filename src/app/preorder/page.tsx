import { PayPlanDemo, PriceDropDemo, VoteDemo } from '@/components/preorder/Demos';
import { PreorderHero } from '@/components/preorder/PreorderHero';
import styles from '@/components/preorder/Preorder.module.css';
import { ArrowUpRightIcon } from '@/components/ui/Icons';
import { buildMetadata } from '@/lib/metadata';
import { FIRST_ACCESS_LINK, preorderLaunchAt } from '@/lib/preorder';

export const metadata = buildMetadata({
  title: 'Pre-order · Opening soon',
  description: "Reserve new REDOXDESIGNX pieces before they're made. Pay a part now, the rest when it lands. Opening soon.",
  path: '/preorder'
});

const MARQUEE = ['Reserve it', 'Pay a part', 'More people, lower price', 'You pick what’s next', 'Yours before it’s made'];

const FLOW = [
  { title: 'Reserve', text: 'Pick your size. Pay a part.' },
  { title: 'We make it', text: 'The batch closes. Production starts.' },
  { title: 'It lands', text: 'Pay the rest. We deliver.' }
];

const VOWS = [
  { lead: 'No batch?', text: 'Every cedi comes back.' },
  { lead: 'Running late?', text: 'Wait, or take your money back. Your call.' },
  { lead: 'Wrong size?', text: 'Change it any time before the batch closes.' }
];

/**
 * Pre-order, before it opens: the same store, a different way to buy.
 * Told like a printed manifesto — rules and type, not boxes — with the
 * ideas you can touch (the crowd, the payment split, the vote) left live.
 */
export default function PreorderPage() {
  return (
    <div className={styles.page}>
      <PreorderHero launchAt={preorderLaunchAt()} />

      <div aria-hidden="true" className={styles.marquee}>
        <div className={styles.marqueeTrack}>
          {[0, 1].map((copy) => (
            <span className={styles.marqueeGroup} key={copy}>
              {MARQUEE.map((word) => (
                <span className={styles.marqueeItem} key={word}>
                  {word}
                  <span className={styles.marqueeX}>✕</span>
                </span>
              ))}
            </span>
          ))}
        </div>
      </div>

      <section aria-labelledby="how-title" className={styles.section} id="how">
        <h2 className={`${styles.sectionTitle} ${styles.reveal}`} id="how-title">
          How it works
        </h2>
        <ol className={styles.flow}>
          {FLOW.map((step, index) => (
            <li className={styles.reveal} key={step.title}>
              <span aria-hidden="true" className={styles.flowNum}>
                0{index + 1}
              </span>
              <strong>{step.title}</strong>
              <span>{step.text}</span>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="price-title" className={styles.chapter}>
        <ChapterHead
          id="price-title"
          text="Bring your church, your class, your team. Every person lowers the price for everyone."
          title="The more who join, the less it costs."
        />
        <PriceDropDemo />
      </section>

      <section aria-labelledby="pay-title" className={styles.chapter}>
        <ChapterHead id="pay-title" text="No paying in full for something you haven’t seen." title="Pay a part now. The rest when it lands." />
        <PayPlanDemo />
      </section>

      <section aria-labelledby="word-title" className={styles.chapter}>
        <ChapterHead id="word-title" text="Written down before you pay a cedi." title="Our word." />
        <ol className={styles.vows}>
          {VOWS.map((vow) => (
            <li className={styles.reveal} key={vow.lead}>
              <strong>{vow.lead}</strong>
              <span>{vow.text}</span>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="next-title" className={styles.chapter}>
        <ChapterHead id="next-title" text="Voters get the link before everyone else." title="You choose what we make next." />
        <VoteDemo />
      </section>

      <section aria-labelledby="first-title" className={styles.finale}>
        <div className={styles.finaleInner}>
          <div>
            <h2 className={styles.finaleTitle} id="first-title">
              Be first
              <br />
              in line.
            </h2>
            <p className={styles.finaleText}>We&rsquo;ll message you on WhatsApp the moment it opens.</p>
            <a className={styles.finaleCta} href={FIRST_ACCESS_LINK} rel="noopener noreferrer" target="_blank">
              Get first access <ArrowUpRightIcon size={18} />
            </a>
          </div>

          <div aria-hidden="true" className={styles.finaleArt}>
            {[
              ['Batch 01', 'Soon'],
              ['Batch 02', '???'],
              ['Batch 03', 'You pick']
            ].map(([batch, word]) => (
              <span className={styles.miniTicket} key={batch}>
                <small>{batch}</small>
                <strong>{word}</strong>
              </span>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}

/** A chapter opens on a hairline: the statement big, one quiet line beside it. */
function ChapterHead({ id, title, text }: { id: string; title: string; text: string }) {
  return (
    <div className={styles.chapterHead}>
      <h2 className={`${styles.chapterTitle} ${styles.reveal}`} id={id}>
        {title}
      </h2>
      <p className={styles.chapterText}>{text}</p>
    </div>
  );
}
