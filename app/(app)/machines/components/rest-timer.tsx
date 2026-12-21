'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { formatRest, restRemainingMs } from '@/lib/machines-state';
import styles from '../tracker.module.css';

interface Props {
  endsAt: number;
  onExtend: () => void;
  onSkip: () => void;
  disabled?: boolean;
}

// Rest timer isolated in its own component: only this small bar re-renders
// once a second, never the charts or photos. Remaining time is derived from
// the absolute deadline and resynchronized when the tab returns to foreground.
export function RestTimer({ endsAt, onExtend, onSkip, disabled = false }: Props) {
  const t = useTranslations('machines.rest');
  const [now, setNow] = useState<number>(() => Date.now());

  useEffect(() => {
    const sync = () => setNow(Date.now());
    sync();
    const timer = window.setInterval(sync, 500);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') sync();
    };
    window.addEventListener('focus', sync);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', sync);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [endsAt]);

  const remaining = restRemainingMs({ restEndsAt: endsAt }, now);
  if (remaining <= 0) return null;

  return (
    <div className={styles.restBar} role="timer" aria-label={t('timerAria')}>
      <span className={styles.restText}>
        {t('label')} <strong>{formatRest(remaining)}</strong>
      </span>
      <div className={styles.restActions}>
        <button
          type="button"
          className={styles.secondaryButton}
          onClick={onExtend}
          disabled={disabled}
          aria-label={t('add30Aria')}
        >
          {t('add30')}
        </button>
        <button
          type="button"
          className={styles.secondaryButton}
          onClick={onSkip}
          disabled={disabled}
        >
          {t('skip')}
        </button>
      </div>
    </div>
  );
}
