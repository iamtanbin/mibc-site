'use client';

import { useCallback, useEffect, useState } from 'react';
import { api } from '@/components/ticketing/api';
import desk from '@/components/ticketing/ticketing.module.css';
import styles from './newsletter.module.css';

// Messages from the Contact page (site/contact.html). Each one came through a door.

type Door = 'partner' | 'events' | 'press' | 'hi';
type Status = 'new' | 'answered' | 'archived';
type Message = { id: number; door: Door; name: string; email: string; message: string; details: Record<string, string>; status: Status; createdAt: number; handledBy: string | null };
type Reply = { messages: Message[]; counts: { status: Status; door: Door; n: number }[]; doors: Record<Door, { label: string; fields: [string, string][] }> };

const STATUS_TABS: [Status, string][] = [['new', 'New'], ['answered', 'Answered'], ['archived', 'Archived']];
const DOOR_TONE: Record<Door, string> = { partner: 'good', events: 'live', press: 'warn', hi: '' };
const when = (value: number) => new Date(value).toLocaleString([], { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const problemText = (problem: unknown) => (problem instanceof Error ? problem.message : 'Something went wrong. Try again.');

export function MessagesScreen() {
  const [status, setStatus] = useState<Status>('new');
  const [door, setDoor] = useState<Door | null>(null);
  const [data, setData] = useState<Reply | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const query = new URLSearchParams({ status, ...(door ? { door } : {}) });
      setData(await api<Reply>(`contact/messages?${query}`));
      setError('');
    } catch (problem) { setError(problemText(problem)); }
  }, [status, door]);
  useEffect(() => { void load(); }, [load]);

  const count = (s: Status, d?: Door) => (data?.counts ?? []).filter(row => row.status === s && (!d || row.door === d)).reduce((n, row) => n + row.n, 0);

  async function change(message: Message, next: Status) {
    try {
      await api(`contact/messages/${message.id}`, { method: 'PATCH', body: { status: next } });
      setOpen(null);
      await load();
    } catch (problem) { setError(problemText(problem)); }
  }

  async function remove(message: Message) {
    if (!window.confirm(`Delete the message from ${message.name}? This cannot be undone.`)) return;
    try {
      await api(`contact/messages/${message.id}`, { method: 'DELETE' });
      setOpen(null);
      await load();
    } catch (problem) { setError(problemText(problem)); }
  }

  return (
    <>
      <h1>Messages</h1>
      <p className={desk.hint}>What people sent from the Contact page. A copy of each also goes to the club inbox, so you can reply from there.</p>
      <nav className={styles.tabs} aria-label="Message status">
        {STATUS_TABS.map(([key, label]) => (
          <button key={key} type="button" aria-current={status === key ? 'page' : undefined} onClick={() => { setStatus(key); setOpen(null); }}>
            {label}{data ? ` (${count(key)})` : ''}
          </button>
        ))}
      </nav>
      <section className={desk.card}>
        <div className={styles.filters} role="group" aria-label="Filter by door">
          <button type="button" aria-pressed={door === null} onClick={() => setDoor(null)}>Every door</button>
          {data && (Object.keys(data.doors) as Door[]).map(key => (
            <button key={key} type="button" aria-pressed={door === key} onClick={() => setDoor(key)}>{data.doors[key].label} ({count(status, key)})</button>
          ))}
        </div>
        {error && <p className={desk.errorText} role="alert">{error}</p>}
        {!data ? <p className={desk.hint}>Loading…</p> : data.messages.length === 0 ? (
          <p className={desk.empty}>{status === 'new' ? 'No new messages. Everything is answered.' : 'Nothing here.'}</p>
        ) : (
          <div className={styles.list}>
            {data.messages.map(message => {
              const isOpen = open === message.id;
              const info = data.doors[message.door];
              const extras = info.fields.filter(([key]) => message.details[key]);
              return (
                <div key={message.id} className={styles.row}>
                  <button type="button" className={styles.row} style={{ padding: 0, borderTop: 0 }} aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : message.id)}>
                    <span className={styles.rowTop}>
                      <b>{message.name}{message.details.organization ? `, ${message.details.organization}` : message.details.outlet ? `, ${message.details.outlet}` : ''}</b>
                      <span className={styles.badge} data-tone={DOOR_TONE[message.door] || undefined}>{info.label}</span>
                    </span>
                    <span className={styles.meta}>{when(message.createdAt)} · {isOpen ? message.email : message.message.slice(0, 110)}{!isOpen && message.message.length > 110 ? '…' : ''}</span>
                  </button>
                  {isOpen && (
                    <div style={{ display: 'grid', gap: 12, paddingTop: 8 }}>
                      {extras.length > 0 && (
                        <p className={styles.meta}>{extras.map(([key, label]) => `${label}: ${message.details[key]}`).join(' · ')}</p>
                      )}
                      <p style={{ margin: 0, whiteSpace: 'pre-wrap', lineHeight: 1.55 }}>{message.message}</p>
                      {message.handledBy && <p className={styles.meta}>Last changed by {message.handledBy}</p>}
                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        <a className={desk.primary} style={{ display: 'inline-flex', alignItems: 'center', textDecoration: 'none' }} href={`mailto:${message.email}?subject=${encodeURIComponent('Re: your message to NSU MIBC')}`}>Reply by email</a>
                        {message.status !== 'answered' && <button type="button" className={desk.secondary} onClick={() => void change(message, 'answered')}>Mark answered</button>}
                        {message.status !== 'new' && <button type="button" className={desk.secondary} onClick={() => void change(message, 'new')}>Move to new</button>}
                        {message.status !== 'archived' && <button type="button" className={desk.secondary} onClick={() => void change(message, 'archived')}>Archive</button>}
                        <button type="button" className={desk.danger} onClick={() => void remove(message)}>Delete</button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </>
  );
}
