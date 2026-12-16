'use client';

import { useEffect, useState } from 'react';
import { formatDeadline } from './api';
import styles from './cases.module.css';

/**
 * Stays at the bottom of the case page: time left and the button to the form.
 * `clockOffset` corrects a device whose clock is wrong, using the server's time.
 */
export function SubmissionBar({ url, deadline, clockOffset }: { url: string; deadline: number | null; clockOffset: number }) {
  const [now, setNow] = useState(() => Date.now() + clockOffset);

  useEffect(() => {
    const tick = () => setNow(Date.now() + clockOffset);
    tick();
    if (!deadline) return;
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [deadline, clockOffset]);

  if (!url && !deadline) return null;

  const left = deadline ? deadline - now : null;
  const closed = left !== null && left <= 0;
  const tone = closed ? 'closed' : left !== null && left < 3600000 ? 'last' : left !== null && left < 86400000 ? 'soon' : 'open';
  const seconds = left === null ? 0 : Math.max(0, Math.ceil(left / 1000));
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor(seconds / 3600) % 24;
  const minutes = Math.floor(seconds / 60) % 60;
  const units = [
    ...(days ? [{ unit: 'd', value: String(days) }] : []),
    { unit: 'h', value: String(hours).padStart(2, '0') },
    { unit: 'm', value: String(minutes).padStart(2, '0') },
    { unit: 's', value: String(seconds % 60).padStart(2, '0') },
  ];

  return (
    <section className={styles.submitBar} data-tone={tone} aria-label="Submission">
      {deadline ? (
        <div className={styles.deadline}>
          {closed ? (
            <strong className={styles.closedTitle}>Submissions closed</strong>
          ) : (
            <div className={styles.countdown} role="timer" aria-label={`Time left: ${days} days, ${hours} hours, ${minutes} minutes`}>
              {units.map(unit => (
                <span key={unit.unit}><b>{unit.value}</b>{unit.unit}</span>
              ))}
            </div>
          )}
          <p>{closed ? 'The deadline was' : 'Closes'} <time dateTime={new Date(deadline).toISOString()}>{formatDeadline(deadline)}</time></p>
        </div>
      ) : (
        <div className={styles.deadline}><p>Send your finished solution through the form.</p></div>
      )}
      {url && !closed && (
        <a className={styles.submitButton} href={url} target="_blank" rel="noopener noreferrer">
          Submit solution
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 17 17 7M8 7h9v9" /></svg>
        </a>
      )}
    </section>
  );
}
