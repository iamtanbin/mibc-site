'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api, eventHeaders, getActiveEvent, setActiveEvent, type Attendee, type Bootstrap, type EventInfo, type EventSummary } from '@/components/ticketing/api';
import { forgetTemplate, generateTickets, uploadBanner } from '@/components/ticketing/banner';
import { caseLink, type CaseItem } from '@/components/cases/api';
import desk from '@/components/ticketing/ticketing.module.css';
import { InboxPreview } from './inbox-preview';
import styles from './pages.module.css';
import { RichEditor, type EditorHandle } from './rich-editor';

type Sent = { id: number; subject: string; ticket: number; state: 'running' | 'paused' | 'done'; last_error: string | null; created_by: string; created_at: number; total: number; sent: number; failed: number; test: number };
type Emails = { emails: Sent[]; quota: { used: number; limit: number }; auto: boolean };
type Who = 'all' | 'leaders' | 'teams' | 'people';

const BLANK = '<p><br></p>';
const STARTER = `<p>Dear {name},</p>${BLANK}${BLANK}${BLANK}<p>Warm regards,</p><p>NSU MIBC</p>`;
const FIELDS: [string, string][] = [['{name}', 'Name'], ['{team}', 'Team'], ['{event}', 'Event name'], ['{date}', 'Date'], ['{time}', 'Time'], ['{venue}', 'Venue']];

// The unsent message of each event is kept on this device, so a reload loses nothing.
const draftKey = (id: number) => `mibc-email-draft:${id}`;
function readDraft(id: number): { subject: string; html: string } {
  try {
    const draft = JSON.parse(localStorage.getItem(draftKey(id)) || 'null');
    if (typeof draft?.html === 'string') return { subject: String(draft.subject ?? ''), html: draft.html };
  } catch { /* start fresh */ }
  return { subject: '', html: STARTER };
}

const problemText = (problem: unknown) => (problem instanceof Error ? problem.message : 'Something went wrong. Try again.');

export function EmailsScreen() {
  const [events, setEvents] = useState<EventSummary[]>([]);
  const [event, setEvent] = useState<EventInfo | null>(null);
  const [people, setPeople] = useState<Attendee[]>([]);
  const [history, setHistory] = useState<Emails | null>(null);
  const [cases, setCases] = useState<CaseItem[]>([]);
  const [who, setWho] = useState<Who>('all');
  const [teams, setTeams] = useState<string[]>([]);
  const [leadersOnly, setLeadersOnly] = useState(false);
  const [ids, setIds] = useState<number[]>([]);
  const [search, setSearch] = useState('');
  const [ticket, setTicket] = useState(false);
  const [subject, setSubject] = useState('');
  const [html, setHtml] = useState(STARTER);
  const [doc, setDoc] = useState(0);
  const editor = useRef<EditorHandle>(null);
  const [testAddress, setTestAddress] = useState('');
  const [busy, setBusy] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [failed, setFailed] = useState<{ id: number; rows: { name: string; email: string; error: string }[] } | null>(null);

  const refresh = useCallback(() => api<Emails>('emails').then(setHistory).catch(problem => setError(problemText(problem))), []);

  const load = useCallback(async () => {
    try {
      const [data, list] = await Promise.all([
        api<Bootstrap>('bootstrap').catch(problem => {
          // The remembered event may have been deleted.
          if (getActiveEvent() === 1) throw problem;
          setActiveEvent(1);
          return api<Bootstrap>('bootstrap');
        }),
        api<{ events: EventSummary[] }>('events'),
      ]);
      setActiveEvent(data.event.id);
      setEvent(data.event);
      const draft = readDraft(data.event.id);
      setSubject(draft.subject);
      setHtml(draft.html);
      setDoc(count => count + 1);
      setPeople(data.attendees.filter(person => person.source !== 'test'));
      setEvents(list.events);
      await refresh();
    } catch (problem) {
      setError(problemText(problem));
    }
  }, [refresh]);

  useEffect(() => {
    void load();
    api<{ cases: CaseItem[] }>('cases').then(data => setCases(data.cases.filter(item => item.published))).catch(() => undefined);
  }, [load]);
  useEffect(() => {
    const timer = setInterval(() => { if (document.visibilityState === 'visible') void refresh(); }, 10000);
    return () => clearInterval(timer);
  }, [refresh]);

  const eventId = event?.id;
  useEffect(() => {
    if (!eventId) return;
    try {
      if (!subject && html === STARTER) localStorage.removeItem(draftKey(eventId));
      else localStorage.setItem(draftKey(eventId), JSON.stringify({ subject, html }));
    } catch { /* optional */ }
  }, [eventId, subject, html]);

  const teamNames = useMemo(() => [...new Set(people.map(person => person.team).filter(Boolean) as string[])].sort(), [people]);
  const type: Who = ticket && who === 'leaders' ? 'all' : who;
  const chosen = useMemo(() => people.filter(person => (type === 'all' ? true
    : type === 'leaders' ? person.leader
      : type === 'teams' ? teams.includes(person.team ?? '') && (ticket || !leadersOnly || person.leader)
        : ids.includes(person.id))), [people, type, teams, ids, ticket, leadersOnly]);
  const reachable = chosen.filter(person => person.email);
  const audience = { type, teams, ids, leadersOnly };

  function chooseEvent(id: number) {
    setActiveEvent(id);
    setEvent(null);
    setTeams([]);
    setIds([]);
    setFailed(null);
    setNotice('');
    setError('');
    void load();
  }

  async function run(label: string, work: () => Promise<string | void>) {
    setBusy(label);
    setNotice('');
    setError('');
    try {
      const message = await work();
      if (message) setNotice(message);
      await refresh();
    } catch (problem) {
      setError(problemText(problem));
    } finally {
      setBusy('');
    }
  }

  const startedText = (started: boolean) => (started || history?.auto ? 'Sending starts within a minute or two.' : 'Now open GitHub and press Run workflow to start sending.');

  const uploadDesign = (file: File | undefined) => file && run('Uploading the design', async () => {
    const response = await fetch('/api/tm/ticket-template', { method: 'PUT', credentials: 'same-origin', headers: { ...eventHeaders(), 'content-type': file.type }, body: file });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'Could not upload the design');
    forgetTemplate();
    // Tickets already drawn use the old design, so they are all drawn again when sending.
    setPeople(list => list.map(person => ({ ...person, ticketReady: false })));
    setEvent(current => (current ? { ...current, hasTemplate: true } : current));
    return 'Ticket design saved. Send a test to see it.';
  });

  const send = () => {
    if (!window.confirm(`Send ${ticket ? 'the ticket email' : 'this email'} "${subject.trim()}" to ${reachable.length} ${reachable.length === 1 ? 'person' : 'people'} in ${event?.name}?`)) return;
    void run('Sending', async () => {
      if (ticket) {
        const missing = reachable.filter(person => !person.ticketReady);
        const problems = await generateTickets(missing, (done, total, saved) => {
          setBusy(`Drawing tickets ${done} of ${total}. Keep this page open.`);
          setPeople(list => list.map(person => (person.id === saved.id ? saved : person)));
        });
        if (problems.length) throw new Error(problems[0]);
      }
      const result = await api<{ queued: number; started: boolean }>('emails', { method: 'POST', body: { subject, html, ticket, audience } });
      // Starts a fresh message, so the same email is not sent twice by accident.
      setSubject('');
      setHtml(STARTER);
      setDoc(count => count + 1);
      return `${result.queued} emails queued. ${startedText(result.started)}`;
    });
  };

  const sendTest = () => run('Sending a test', async () => {
    if (ticket) {
      const made = await api<{ attendee: Attendee }>('test-person', { method: 'POST', body: { email: testAddress } });
      await uploadBanner(made.attendee);
    }
    const result = await api<{ started: boolean }>('emails', { method: 'POST', body: { subject, html, ticket, test: testAddress } });
    return `Test queued for ${testAddress}. ${startedText(result.started)}`;
  });

  const act = (id: number, action: 'pause' | 'resume' | 'retry') => run('Working', async () => { await api(`emails/${id}/${action}`, { method: 'POST', body: {} }); });
  const toggle = <T,>(list: T[], value: T) => (list.includes(value) ? list.filter(item => item !== value) : [...list, value]);

  if (!event) return <>{error ? <p className={desk.errorText} role="alert">{error}</p> : <p className={desk.hint}>Loading…</p>}</>;
  const needsDesign = ticket && !event.hasTemplate;
  const written = html !== STARTER && /<img\b|[^\s]/.test(html.replace(/<(?!img)[^>]*>|&nbsp;/g, ''));
  const ready = Boolean(subject.trim()) && written && !needsDesign && !busy;
  const left = history ? Math.max(0, history.quota.limit - history.quota.used) : null;

  return (
    <>
      <h1>Emails</h1>
      <label><span>Event</span>
        <select value={event.id} onChange={change => chooseEvent(Number(change.target.value))}>
          {events.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
      </label>

      <section className={desk.card}>
        <h2>Who gets it</h2>
        {!people.length && <p className={desk.hint}>No people in this event yet. Add them under Events.</p>}
        {([['all', 'Everyone in the event'], ['leaders', 'Team leaders only'], ['teams', 'Chosen teams'], ['people', 'Chosen people']] as [Who, string][])
          .filter(([value]) => !(ticket && value === 'leaders') && !((value === 'leaders' || value === 'teams') && !teamNames.length))
          .map(([value, label]) => (
            <label key={value} className="option"><input type="radio" name="who" checked={type === value} onChange={() => setWho(value)} /><span>{label}</span></label>
          ))}
        {type === 'teams' && (
          <>
            <div className={styles.choices}>
              {teamNames.map(team => <label key={team} className="option"><input type="checkbox" checked={teams.includes(team)} onChange={() => setTeams(toggle(teams, team))} /><span>{team}</span></label>)}
            </div>
            {!ticket && <label className="option"><input type="checkbox" checked={leadersOnly} onChange={() => setLeadersOnly(!leadersOnly)} /><span>Only the leader of each chosen team</span></label>}
          </>
        )}
        {type === 'people' && (
          <>
            <input type="search" className={desk.search} value={search} onChange={change => setSearch(change.target.value)} placeholder="Search name, team or email" aria-label="Search people" />
            <div className={styles.choices}>
              {people.filter(person => [person.name, person.team, person.email].join(' ').toLowerCase().includes(search.toLowerCase())).slice(0, 100).map(person => (
                <label key={person.id} className="option"><input type="checkbox" checked={ids.includes(person.id)} onChange={() => setIds(toggle(ids, person.id))} /><span>{person.name}{person.team ? ` · ${person.team}` : ''}</span></label>
              ))}
            </div>
          </>
        )}
        <p className={desk.hint}>
          <b>{reachable.length}</b> {reachable.length === 1 ? 'email' : 'emails'} will be sent.
          {chosen.length > reachable.length ? ` ${chosen.length - reachable.length} chosen have no email address.` : ''}
          {left !== null ? ` ${left} left in today's limit${reachable.length > left ? ', so the rest wait until tomorrow' : ''}.` : ''}
        </p>
      </section>

      <section className={desk.card}>
        <h2>Message</h2>
        <label className="option"><input type="checkbox" checked={ticket} onChange={() => setTicket(!ticket)} /><span><b>Ticket</b>: attach each person&apos;s own QR ticket</span></label>
        {ticket && (
          <>
            <p className={desk.hint}>{event.hasTemplate ? 'A ticket design is saved for this event. Choose a file only to replace it.' : 'Upload the ticket design: an image with one white square for the QR code.'}</p>
            <label className={desk.fileButton}>
              <input type="file" accept="image/png,image/jpeg,image/webp" disabled={Boolean(busy)} onChange={change => void uploadDesign(change.target.files?.[0])} />
              <span>{event.hasTemplate ? 'Replace ticket design' : 'Upload ticket design'}</span>
            </label>
          </>
        )}
        <label><span>Subject</span><input value={subject} onChange={change => setSubject(change.target.value)} maxLength={200} /></label>
        <RichEditor ref={editor} docKey={`${event.id}:${doc}`} initial={html} starter={STARTER} spacing="letter" label="Message" fields={FIELDS} onChange={setHtml} />
        <p className={desk.hint}>Copy the draft in Google Docs and paste it here: headings, bold, lists, links, tables and pictures stay. Fonts are made the same so every inbox shows it well. {'{name}, {team}, {event}, {date}, {time} and {venue}'} are filled in for each person.</p>
        {cases.length > 0 && (
          <select value="" aria-label="Add a case link" onChange={change => {
            const item = cases.find(entry => entry.slug === change.target.value);
            if (item) editor.current?.insert(`<a href="${caseLink(item.slug)}">Open the case: ${item.title.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</a>`);
          }}>
            <option value="">Add a case link…</option>
            {cases.map(item => <option key={item.id} value={item.slug}>{item.title}</option>)}
          </select>
        )}
      </section>

      <InboxPreview key={event.id} subject={subject} html={html} ticket={ticket} people={reachable} />

      <section className={desk.card}>
        <h2>Test, then send</h2>
        <label><span>Send a test to</span><input type="email" value={testAddress} onChange={change => setTestAddress(change.target.value)} placeholder="you@example.com" /></label>
        <button type="button" className={desk.secondary} disabled={!ready || !testAddress.includes('@')} onClick={() => void sendTest()}>Send test</button>
        <button type="button" className={desk.primary} disabled={!ready || !reachable.length} onClick={send}>Send to {reachable.length}</button>
        {busy && <p className={desk.hint} role="status">{busy}…</p>}
        {notice && <p className={desk.success} role="status">{notice}</p>}
        {error && <p className={desk.errorText} role="alert">{error}</p>}
      </section>

      <section className={desk.card}>
        <h2>Sent for this event</h2>
        {!history?.emails.length && <p className={desk.hint}>Nothing sent yet.</p>}
        {history?.emails.map(email => (
          <div key={email.id} className={styles.item}>
            <b>{email.test ? 'Test: ' : ''}{email.subject}</b>
            <p className={desk.hint}>{email.ticket ? 'Ticket' : 'Information'} · {email.sent} of {email.total} sent{email.failed ? ` · ${email.failed} failed` : ''} · {email.state === 'running' ? 'Sending' : email.state === 'paused' ? 'Paused' : 'Finished'}</p>
            {email.last_error && <p className={desk.errorText}>{email.last_error}</p>}
            <div className={desk.row}>
              {email.state === 'running' && <button type="button" className={desk.linkButton} onClick={() => void act(email.id, 'pause')}>Pause</button>}
              {email.state === 'paused' && <button type="button" className={desk.linkButton} onClick={() => void act(email.id, 'resume')}>Resume</button>}
              {email.failed > 0 && <button type="button" className={desk.linkButton} onClick={() => void api<{ failed: { name: string; email: string; error: string }[] }>(`emails/${email.id}`).then(data => setFailed({ id: email.id, rows: data.failed }))}>Who failed</button>}
              {email.failed > 0 && <button type="button" className={desk.linkButton} onClick={() => void act(email.id, 'retry')}>Send failed again</button>}
            </div>
            {failed?.id === email.id && failed.rows.map(row => <p key={row.email} className={desk.hint}>{row.name} · {row.email} · {row.error}</p>)}
          </div>
        ))}
      </section>
    </>
  );
}
