'use client';

import { useEffect, useRef, useState } from 'react';
import { api, type Attendee } from '@/components/ticketing/api';
import desk from '@/components/ticketing/ticketing.module.css';
import styles from './inbox-preview.module.css';

type Rendered = { subject: string; html: string; to: { name: string; email: string }; attachment: string | null; used: string[]; empty: string[]; unknown: string[] };

const NAMES: Record<string, string> = { event: 'name', date: 'date', time: 'time', venue: 'venue' };

/** Shows the message as one real person will get it. The server draws it with the same code that sends it. */
export function InboxPreview({ subject, html, ticket, people }: { subject: string; html: string; ticket: boolean; people: Attendee[] }) {
  const [personId, setPersonId] = useState(0);
  const [size, setSize] = useState<'computer' | 'phone'>('computer');
  const [view, setView] = useState<Rendered | null>(null);
  const [error, setError] = useState('');
  const [height, setHeight] = useState(320);
  const frame = useRef<HTMLIFrameElement>(null);
  const person = people.find(item => item.id === personId) ?? people[0];
  const id = person?.id ?? 0;

  useEffect(() => {
    let current = true;
    const timer = setTimeout(() => {
      api<Rendered>('emails/render', { method: 'POST', body: { subject, html, ticket, personId: id } })
        .then(result => { if (current) { setView(result); setError(''); } })
        .catch(problem => { if (current) setError(problem instanceof Error ? problem.message : 'The preview could not be drawn'); });
    }, 500);
    return () => { current = false; clearTimeout(timer); };
  }, [subject, html, ticket, id]);

  const measure = () => {
    const page = frame.current?.contentDocument?.documentElement;
    if (page) setHeight(Math.min(1600, Math.max(200, (page.querySelector('body > div') as HTMLElement | null)?.offsetHeight ?? page.scrollHeight)));
  };
  // A narrower preview wraps into more lines, so its height follows its width.
  const shown = Boolean(view);
  useEffect(() => {
    if (!frame.current) return undefined;
    let width = 0;
    const watch = new ResizeObserver(([entry]) => {
      if (entry.contentRect.width === width) return;
      width = entry.contentRect.width;
      measure();
    });
    watch.observe(frame.current);
    return () => watch.disconnect();
  }, [shown]);

  const noTeam = view?.used.includes('team') ? people.filter(item => !item.team).length : 0;
  return (
    <section className={desk.card}>
      <div className={styles.head}>
        <h2>How they will see it</h2>
        <div className={styles.sizes}>
          <button type="button" aria-pressed={size === 'computer'} onClick={() => setSize('computer')}>Computer</button>
          <button type="button" aria-pressed={size === 'phone'} onClick={() => setSize('phone')}>Phone</button>
        </div>
      </div>
      {people.length > 1 && (
        <label><span>Show it as</span>
          <select value={id} onChange={change => setPersonId(Number(change.target.value))}>
            {people.slice(0, 300).map(item => <option key={item.id} value={item.id}>{item.name}{item.team ? ` (${item.team})` : ''}</option>)}
          </select>
        </label>
      )}
      {view?.unknown.map(word => <p key={word} className={desk.errorText}>Nothing will fill in {word}. Fix the spelling or remove the brackets.</p>)}
      {view?.empty.map(key => <p key={key} className={desk.errorText}>This event has no {NAMES[key]} yet, so lines with {`{${key}}`} are left out. Add it under Events.</p>)}
      {noTeam > 0 && <p className={desk.errorText}>{noTeam} {noTeam === 1 ? 'person has' : 'people have'} no team, so lines with {'{team}'} are left out for them.</p>}
      {error && <p className={desk.errorText} role="alert">{error}</p>}
      {view && (
        <div className={styles.mail} data-size={size}>
          <p className={styles.subject}>{view.subject || 'No subject yet'}</p>
          <div className={styles.from}>
            <span className={styles.face} aria-hidden="true">N</span>
            <p><b>NSU MIBC</b> <span>&lt;info@nsumibc.online&gt;</span><br /><span>to {view.to.name}{view.to.email ? ` <${view.to.email}>` : ''}</span></p>
          </div>
          <iframe ref={frame} title="Email preview" sandbox="allow-same-origin allow-popups" style={{ height }} onLoad={measure} srcDoc={view.html.replace('<body', '<base target="_blank"><body')} />
          {view.attachment && <p className={styles.file}>Attached: {view.attachment}</p>}
        </div>
      )}
    </section>
  );
}
