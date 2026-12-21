'use client';

import { useEffect, useState } from 'react';
import { formatCurrency } from '@/lib/format';
import type { RelayLandmarkOption } from '@/lib/relay-shared';
import styles from './CartDrawer.module.css';

interface Props {
  area: string;
  selected: RelayLandmarkOption | null;
  onChange: (landmark: RelayLandmarkOption | null) => void;
  onRefresh: (landmark: RelayLandmarkOption | null) => void;
}

export function RelayLandmarks({ area, selected, onChange, onRefresh }: Props) {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{
    area: string; attempt: number; landmarks: RelayLandmarkOption[]; attribution: string; error: boolean;
  } | null>(null);
  const current = result?.area === area && result.attempt === attempt ? result : null;

  useEffect(() => {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 12000);
    let active = true;
    void fetch(`/api/relay/landmarks?area=${encodeURIComponent(area)}`, { signal: controller.signal, cache: 'no-store' })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok || !Array.isArray(data?.landmarks)) throw new Error('Landmarks unavailable');
        if (active) setResult({ area, attempt, landmarks: data.landmarks, attribution: data.attribution || '', error: false });
      })
      .catch(() => {
        if (active) setResult({ area, attempt, landmarks: [], attribution: '', error: true });
      })
      .finally(() => window.clearTimeout(timeout));
    return () => { active = false; controller.abort(); window.clearTimeout(timeout); };
  }, [area, attempt]);

  const landmarks = current?.landmarks || [];
  const selectedIndex = selected ? landmarks.findIndex((item) =>
    item.name === selected.name && item.lat === selected.lat && item.lng === selected.lng
  ) : -1;

  useEffect(() => {
    if (!current || !selected) return;
    const listed = current.landmarks.find((item) => item.name === selected.name && item.lat === selected.lat && item.lng === selected.lng);
    if (!listed) onRefresh(null);
    else if (listed.price !== selected.price || listed.minutes !== selected.minutes || listed.kind !== selected.kind) onRefresh(listed);
  }, [current, selected, onRefresh]);

  return (
    <div className={styles.field}>
      <label className={styles.fieldLabel} htmlFor="relay-landmark">Nearby Landmark</label>
      <select
        aria-busy={!current}
        aria-describedby="relay-landmark-note"
        className={styles.input}
        disabled={!current || current.error || landmarks.length === 0}
        id="relay-landmark"
        onChange={(event) => onChange(event.target.value === '' ? null : landmarks[Number(event.target.value)] || null)}
        value={selectedIndex < 0 ? '' : String(selectedIndex)}
      >
        <option value="">{!current ? 'Loading nearby landmarks…' : 'Choose a nearby landmark'}</option>
        {landmarks.map((item, index) => (
          <option key={`${item.name}:${item.lat}:${item.lng}`} value={index}>{item.name} · {formatCurrency(item.price)}</option>
        ))}
      </select>
      <p className={styles.fieldHint} id="relay-landmark-note" role="status">
        {!current ? 'Finding places near your area.' : current.error ? (
          <>Couldn’t load landmarks. <button className={styles.inlineLink} onClick={() => setAttempt((value) => value + 1)} type="button">Retry</button> or enter directions below.</>
        ) : landmarks.length === 0 ? 'No landmarks listed here. Enter directions below.' : (
          <>Not listed? Enter directions below.{current.attribution ? ` ${current.attribution}` : ''}</>
        )}
      </p>
    </div>
  );
}
