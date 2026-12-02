import Link from 'next/link';
import { ArrowUpRightIcon } from '@/components/ui/Icons';
import { PREORDER_PATH } from '@/lib/preorder';
import styles from './PreorderTeaser.module.css';

/** One line across the home page, between two rules, pointing at what's coming. */
export function PreorderTeaser() {
  return (
    <section aria-label="Pre-order" className={styles.wrap}>
      <Link className={styles.strip} href={PREORDER_PATH}>
        <span className={styles.title}>Pre-order</span>
        <span className={styles.line}>Yours before it&rsquo;s made.</span>
        <span className={styles.go}>
          Opening soon
          <span className={styles.arrow}>
            <ArrowUpRightIcon size={16} />
          </span>
        </span>
      </Link>
    </section>
  );
}
