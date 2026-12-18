'use client';

import { useEffect, useState } from 'react';
import { api, type EventSummary, type SupportSummary } from '@/components/ticketing/api';
import desk from '@/components/ticketing/ticketing.module.css';
import type { User } from './gate';
import styles from './pages.module.css';

export function HomeScreen({ user }: { user: User }) {
  const [events, setEvents] = useState<EventSummary[]>([]);
  const [waiting, setWaiting] = useState<number | null>(null);
  const [left, setLeft] = useState<number | null>(null);
  const [fresh, setFresh] = useState<number | null>(null);

  useEffect(() => {
    api<{ events: EventSummary[] }>('events').then(data => setEvents(data.events)).catch(() => undefined);
    api<SupportSummary>('support/summary').then(data => setWaiting(data.waiting)).catch(() => undefined);
    if (user.role === 'super') api<{ new: number }>('contact/summary').then(data => setFresh(data.new)).catch(() => undefined);
    api<{ quota: { used: number; limit: number } }>('emails').then(data => setLeft(Math.max(0, data.quota.limit - data.quota.used))).catch(() => undefined);
  }, [user.role]);

  return (
    <>
      <h1>Today</h1>
      <p className={desk.hint}>Signed in as {user.name}{user.role === 'super' ? ', super admin' : ', helper'}.</p>
      <div className={styles.tiles}>
        <a className={desk.stat} href="/ticketmanagement/#support"><b>{waiting ?? '…'}</b><span>Chats waiting for a reply</span></a>
        {user.role === 'super' && <a className={desk.stat} href="/organizer/messages/"><b>{fresh ?? '…'}</b><span>New contact messages</span></a>}
        <div className={desk.stat}><b>{left ?? '…'}</b><span>Emails left today</span></div>
      </div>
      <section className={desk.card}>
        <h2>Events</h2>
        {events.map(event => (
          <div key={event.id} className={styles.item}>
            <b>{event.name}</b>
            <p className={desk.hint}>{[event.eventDate, event.venue].filter(Boolean).join(' · ') || 'No date yet'} · {event.total} people · {event.present} attended</p>
          </div>
        ))}
      </section>
      <button type="button" className={desk.secondary} onClick={() => void api('logout', { method: 'POST', body: {} }).then(() => window.location.reload())}>Sign out</button>
      {user.role === 'super' && <a className={desk.linkButton} href="https://mibc-usage-dashboard.tanbinislam35.workers.dev" target="_blank" rel="noopener">Open the usage dashboard</a>}
    </>
  );
}
