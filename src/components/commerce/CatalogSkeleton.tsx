import styles from '@/app/pages.module.css';

/** Placeholder product grid shown the moment a catalogue page is opened. */
export function CatalogSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading products" className={styles.homePage}>
      <section className={styles.catalogSection}>
        <div className={styles.landingGrid}>
          {Array.from({ length: 8 }, (_, index) => (
            <div key={index}>
              <div className="skeleton" style={{ aspectRatio: '3 / 4', borderRadius: 8 }} />
              <div className="skeleton" style={{ height: 14, width: '60%', marginTop: 12, borderRadius: 4 }} />
              <div className="skeleton" style={{ height: 14, width: '30%', marginTop: 8, borderRadius: 4 }} />
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
