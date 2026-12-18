'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { api } from '@/components/ticketing/api';
import desk from '@/components/ticketing/ticketing.module.css';
import styles from './newsletter.module.css';

// ---------- Types ----------

type Status = 'subscribed' | 'unsubscribed' | 'bounced';
type Subscriber = { id: number; email: string; name: string; tags: string[]; status: Status; source: string; createdAt: number; unsubscribedAt: number | null };
type Summary = { counts: Record<Status, number>; start: number; joins: number[]; leaves: number[]; tags: { tag: string; count: number }[]; quota: { used: number; limit: number }; auto: boolean };
type Stats = { total: number; sent: number; failed: number; skipped: number; waiting: number; opened: number; clicked: number; unsubscribed: number };
type State = 'draft' | 'scheduled' | 'running' | 'paused' | 'done';
type Campaign = { id: number; subject: string; preheader: string; html: string; audience: string; state: State; sendAt: number | null; startedAt: number | null; createdBy: string; createdAt: number; updatedAt: number; lastError: string | null; stats: Stats };
type Person = { email: string; name: string; status: string; error: string | null; sent_at: number | null; opened_at: number | null; clicked_at: number | null; opens: number; clicks: number };
type View = { tab: 'overview' | 'subscribers' | 'campaigns' } | { tab: 'edit' | 'report'; id: number };

const problemText = (problem: unknown) => (problem instanceof Error ? problem.message : 'Something went wrong. Try again.');
const percent = (part: number, whole: number) => (whole ? Math.round((part / whole) * 100) : 0);
const day = (value: number) => new Date(value).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' });
const when = (value: number | null) => (value ? new Date(value).toLocaleString([], { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '');
const plural = (count: number, word: string) => `${count.toLocaleString()} ${word}${count === 1 ? '' : 's'}`;

function readView(): View {
  const [tab, id] = window.location.hash.slice(1).split('/');
  if ((tab === 'edit' || tab === 'report') && Number(id)) return { tab, id: Number(id) };
  if (tab === 'subscribers' || tab === 'campaigns') return { tab };
  return { tab: 'overview' };
}

const STATE_LABEL: Record<State, [string, string]> = {
  draft: ['Draft', ''],
  scheduled: ['Scheduled', 'warn'],
  running: ['Sending', 'live'],
  paused: ['Paused', 'bad'],
  done: ['Sent', 'good'],
};
const STATUS_TONE: Record<Status, string> = { subscribed: 'good', unsubscribed: '', bounced: 'bad' };

function Badge({ tone, children }: { tone?: string; children: ReactNode }) {
  return <span className={styles.badge} data-tone={tone || undefined}>{children}</span>;
}

// ---------- The screen ----------

export function NewsletterScreen() {
  const [view, setViewState] = useState<View>({ tab: 'overview' });
  useEffect(() => {
    const update = () => setViewState(readView());
    update();
    window.addEventListener('hashchange', update);
    return () => window.removeEventListener('hashchange', update);
  }, []);
  const go = useCallback((next: View) => {
    window.location.hash = 'id' in next ? `${next.tab}/${next.id}` : next.tab;
    window.scrollTo({ top: 0 });
  }, []);
  const active = view.tab === 'edit' || view.tab === 'report' ? 'campaigns' : view.tab;

  return (
    <>
      <h1>Newsletter</h1>
      <nav className={styles.tabs} aria-label="Newsletter sections">
        {([['overview', 'Overview'], ['subscribers', 'Subscribers'], ['campaigns', 'Newsletters']] as const).map(([tab, label]) => (
          <button key={tab} type="button" aria-current={active === tab ? 'page' : undefined} onClick={() => go({ tab })}>{label}</button>
        ))}
      </nav>
      {view.tab === 'overview' && <Overview go={go} />}
      {view.tab === 'subscribers' && <Subscribers />}
      {view.tab === 'campaigns' && <Campaigns go={go} />}
      {view.tab === 'edit' && <Editor key={view.id} id={view.id} go={go} />}
      {view.tab === 'report' && <Report key={view.id} id={view.id} go={go} />}
    </>
  );
}

// ---------- Overview ----------

function JoinChart({ summary }: { summary: Summary }) {
  const max = Math.max(1, ...summary.joins);
  const label = (index: number) => new Date(summary.start + index * 86_400_000).toLocaleDateString([], { day: 'numeric', month: 'short' });
  return (
    <div className={styles.chart}>
      <div className={styles.bars} role="img" aria-label={`New subscribers per day for the last 30 days, ${summary.joins.reduce((a, b) => a + b, 0)} in total`}>
        {summary.joins.map((count, index) => (
          <button key={index} type="button" className={styles.bar} data-zero={count === 0} aria-label={`${label(index)}: ${plural(count, 'new subscriber')}`}>
            <i style={{ height: `${Math.max(2, (count / max) * 100)}%` }} />
            <span className={styles.tip}>{label(index)}: <b>{count}</b> joined{summary.leaves[index] ? `, ${summary.leaves[index]} left` : ''}</span>
          </button>
        ))}
      </div>
      <div className={styles.axis}><span>{label(0)}</span><span>Today</span></div>
      <details>
        <summary className={desk.hint}>Show as a table</summary>
        <table className={styles.table}>
          <thead><tr><th>Day</th><th>Left</th><th>Joined</th></tr></thead>
          <tbody>{summary.joins.map((count, index) => (count || summary.leaves[index]) ? <tr key={index}><td>{label(index)}</td><td>{summary.leaves[index]}</td><td>{count}</td></tr> : null)}</tbody>
        </table>
      </details>
    </div>
  );
}

function Overview({ go }: { go: (view: View) => void }) {
  const [summary, setSummary] = useState<Summary | null>(null);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [error, setError] = useState('');
  useEffect(() => {
    api<Summary>('newsletter/summary').then(setSummary).catch(problem => setError(problemText(problem)));
    api<{ campaigns: Campaign[] }>('newsletter/campaigns').then(data => setCampaigns(data.campaigns)).catch(() => undefined);
  }, []);
  if (error) return <p className={desk.errorText} role="alert">{error}</p>;
  if (!summary) return <p className={desk.hint}>Loading…</p>;

  const sent = campaigns.filter(item => item.state === 'done' && item.stats.sent > 0);
  const average = (pick: (stats: Stats) => number) => (sent.length ? Math.round(sent.reduce((sum, item) => sum + percent(pick(item.stats), item.stats.sent), 0) / sent.length) : null);
  const joined = summary.joins.reduce((a, b) => a + b, 0);
  const left = Math.max(0, summary.quota.limit - summary.quota.used);
  const openRate = average(stats => stats.opened);
  const clickRate = average(stats => stats.clicked);

  return (
    <>
      <div className={styles.tiles}>
        <div className={styles.tile}><b>{summary.counts.subscribed.toLocaleString()}</b><span>Subscribed</span></div>
        <div className={styles.tile}><b>{joined.toLocaleString()}</b><span>Joined in 30 days</span></div>
        <div className={styles.tile}><b>{openRate === null ? '–' : `${openRate}%`}</b><span>Average open rate</span></div>
        <div className={styles.tile}><b>{clickRate === null ? '–' : `${clickRate}%`}</b><span>Average click rate</span></div>
        <div className={styles.tile}><b>{summary.counts.unsubscribed.toLocaleString()}</b><span>Unsubscribed</span><small>{summary.counts.bounced ? `${summary.counts.bounced} bounced` : 'None bounced'}</small></div>
        <div className={styles.tile}><b>{left.toLocaleString()}</b><span>Emails left today</span><small>Shared with event emails</small></div>
      </div>
      <section className={desk.card}>
        <h2>New subscribers</h2>
        <JoinChart summary={summary} />
      </section>
      <section className={desk.card}>
        <div className={styles.head}>
          <h2>Latest newsletters</h2>
          <button type="button" className={desk.linkButton} onClick={() => go({ tab: 'campaigns' })}>See all</button>
        </div>
        {!campaigns.length && <p className={desk.hint}>Nothing written yet. Open Newsletters to write the first one.</p>}
        <div className={styles.list}>{campaigns.slice(0, 4).map(item => <CampaignRow key={item.id} item={item} go={go} />)}</div>
      </section>
      {summary.tags.length > 0 && (
        <section className={desk.card}>
          <h2>Tags</h2>
          <p className={desk.hint}>Send a newsletter to one tag only, for example alumni. Add tags on the Subscribers tab or when importing.</p>
          <div className={styles.chips}>{summary.tags.map(tag => <span key={tag.tag} className={styles.chip}>{tag.tag} · {tag.count}</span>)}</div>
        </section>
      )}
      <section className={desk.card}>
        <h2>How people join</h2>
        <ul className={desk.hint} style={{ margin: 0, paddingLeft: 20, display: 'grid', gap: 4 }}>
          <li>The Join box at the bottom of every page</li>
          <li>The sign-up form on the Home page</li>
          <li>The sign-up box on the Events page</li>
          <li>A Join link at the end of event emails</li>
        </ul>
        <p className={desk.hint}>They type their email and press Join. That's it.</p>
      </section>
    </>
  );
}

// ---------- Subscribers ----------

function parseCsv(text: string) {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (quoted) {
      if (char === '"' && text[index + 1] === '"') { cell += '"'; index += 1; } else if (char === '"') quoted = false; else cell += char;
    } else if (char === '"') quoted = true;
    else if (char === ',') { row.push(cell); cell = ''; } else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[index + 1] === '\n') index += 1;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += char;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter(line => line.some(value => value.trim()));
}

const looksLikeEmail = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value.trim());

// Finds the email and name columns, with or without a heading row.
function readSheet(text: string) {
  const rows = parseCsv(text);
  if (!rows.length) return [];
  const heading = rows[0].map(value => value.trim().toLowerCase());
  const hasHeading = !rows[0].some(looksLikeEmail);
  const body = hasHeading ? rows.slice(1) : rows;
  let emailColumn = hasHeading ? heading.findIndex(value => value.includes('email') || value.includes('e-mail')) : -1;
  if (emailColumn < 0) {
    const width = Math.max(...body.map(line => line.length));
    let best = 0;
    for (let column = 0; column < width; column += 1) {
      const hits = body.filter(line => looksLikeEmail(line[column] ?? '')).length;
      if (hits > best) { best = hits; emailColumn = column; }
    }
  }
  if (emailColumn < 0) return [];
  const nameColumn = hasHeading ? heading.findIndex(value => value === 'name' || value.includes('full name') || value.includes('your name')) : -1;
  return body.map(line => ({ email: (line[emailColumn] ?? '').trim(), name: nameColumn >= 0 ? (line[nameColumn] ?? '').trim() : '' }));
}

function SubscriberEditor({ person, onDone }: { person: Subscriber; onDone: () => void }) {
  const [name, setName] = useState(person.name);
  const [tags, setTags] = useState(person.tags.join(', '));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const run = async (work: () => Promise<unknown>) => {
    setBusy(true); setError('');
    try { await work(); onDone(); } catch (problem) { setError(problemText(problem)); } finally { setBusy(false); }
  };
  return (
    <div className={desk.card}>
      <b>{person.email}</b>
      <p className={desk.hint}>Joined {day(person.createdAt)} from {person.source}.{person.unsubscribedAt ? ` Unsubscribed ${day(person.unsubscribedAt)}.` : ''}</p>
      <label><span>Name</span><input value={name} onChange={change => setName(change.target.value)} maxLength={120} /></label>
      <label><span>Tags, separated by commas</span><input value={tags} onChange={change => setTags(change.target.value)} placeholder="alumni, faculty" /></label>
      <div className={desk.row}>
        <button type="button" className={desk.primary} disabled={busy} onClick={() => void run(() => api(`newsletter/subscribers/${person.id}`, { method: 'PATCH', body: { name, tags } }))}>Save</button>
        {person.status === 'subscribed'
          ? <button type="button" className={desk.secondary} disabled={busy} onClick={() => void run(() => api(`newsletter/subscribers/${person.id}`, { method: 'PATCH', body: { status: 'unsubscribed' } }))}>Unsubscribe</button>
          : <button type="button" className={desk.secondary} disabled={busy} onClick={() => { if (window.confirm(`Only subscribe ${person.email} again if they asked for it. Continue?`)) void run(() => api(`newsletter/subscribers/${person.id}`, { method: 'PATCH', body: { status: 'subscribed' } })); }}>Subscribe again</button>}
        <button type="button" className={desk.danger} disabled={busy} onClick={() => { if (window.confirm(`Delete ${person.email} for good? Their past newsletter results stay, but they leave the list.`)) void run(() => api(`newsletter/subscribers/${person.id}`, { method: 'DELETE' })); }}>Delete</button>
        <button type="button" className={desk.linkButton} onClick={onDone}>Close</button>
      </div>
      {error && <p className={desk.errorText} role="alert">{error}</p>}
    </div>
  );
}

function Subscribers() {
  const [rows, setRows] = useState<Subscriber[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [tag, setTag] = useState('');
  const [tags, setTags] = useState<{ tag: string; count: number }[]>([]);
  const [open, setOpen] = useState<number | null>(null);
  const [panel, setPanel] = useState<'' | 'add' | 'import'>('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const query = useMemo(() => new URLSearchParams({ ...(q.trim() ? { q: q.trim() } : {}), ...(status ? { status } : {}), ...(tag ? { tag } : {}) }).toString(), [q, status, tag]);
  const load = useCallback(() => {
    api<{ subscribers: Subscriber[]; total: number }>(`newsletter/subscribers?${query}&page=${page}`)
      .then(data => { setRows(data.subscribers); setTotal(data.total); setError(''); })
      .catch(problem => setError(problemText(problem)));
    api<Summary>('newsletter/summary').then(data => setTags(data.tags)).catch(() => undefined);
  }, [query, page]);
  useEffect(() => { const timer = setTimeout(load, 250); return () => clearTimeout(timer); }, [load]);
  useEffect(() => { setPage(0); }, [query]);

  async function exportCsv() {
    const response = await fetch(`/api/tm/newsletter/subscribers.csv?${query}`, { credentials: 'same-origin' });
    if (!response.ok) { setError('Could not export. Try again.'); return; }
    const link = document.createElement('a');
    link.href = URL.createObjectURL(await response.blob());
    link.download = 'mibc-newsletter-subscribers.csv';
    link.click();
    URL.revokeObjectURL(link.href);
  }

  const pages = Math.max(1, Math.ceil(total / 50));
  return (
    <>
      <section className={desk.card}>
        <div className={styles.head}>
          <h2>{plural(total, 'person')}{status || tag || q ? ' found' : ' on the list'}</h2>
          <div className={desk.row}>
            <button type="button" className={desk.secondary} onClick={() => setPanel(panel === 'add' ? '' : 'add')}>Add</button>
            <button type="button" className={desk.secondary} onClick={() => setPanel(panel === 'import' ? '' : 'import')}>Import</button>
            <button type="button" className={desk.secondary} onClick={() => void exportCsv()}>Export</button>
          </div>
        </div>
        {panel === 'add' && <AddPanel onDone={message => { setPanel(''); setNotice(message); load(); }} />}
        {panel === 'import' && <ImportPanel onDone={message => { setPanel(''); setNotice(message); load(); }} />}
        {notice && <p className={desk.success} role="status">{notice}</p>}
        <div className={styles.tools}>
          <input type="search" className={desk.search} value={q} onChange={change => setQ(change.target.value)} placeholder="Search email or name" aria-label="Search subscribers" />
          <select value={status} onChange={change => setStatus(change.target.value)} aria-label="Status">
            <option value="">Everyone</option>
            <option value="subscribed">Subscribed</option>
            <option value="unsubscribed">Unsubscribed</option>
            <option value="bounced">Bounced</option>
          </select>
          <select value={tag} onChange={change => setTag(change.target.value)} aria-label="Tag">
            <option value="">All tags</option>
            {tags.map(item => <option key={item.tag} value={item.tag}>{item.tag}</option>)}
          </select>
        </div>
        {error && <p className={desk.errorText} role="alert">{error}</p>}
        <div className={styles.list}>
          {!rows.length && !error && <p className={desk.hint}>{query ? 'Nobody matches.' : 'Nobody has joined yet. People join with the Join box on the website.'}</p>}
          {rows.map(person => (open === person.id
            ? <SubscriberEditor key={person.id} person={person} onDone={() => { setOpen(null); load(); }} />
            : (
              <button key={person.id} type="button" className={styles.row} onClick={() => setOpen(person.id)}>
                <span className={styles.rowTop}><b>{person.email}</b><Badge tone={STATUS_TONE[person.status]}>{person.status}</Badge></span>
                <span className={styles.meta}>{[person.name, `joined ${day(person.createdAt)}`, person.source].filter(Boolean).join(' · ')}</span>
                {person.tags.length > 0 && <span className={styles.chips}>{person.tags.map(item => <span key={item} className={styles.chip}>{item}</span>)}</span>}
              </button>
            )))}
        </div>
        {pages > 1 && (
          <div className={styles.pager}>
            <button type="button" className={desk.linkButton} disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</button>
            <span>Page {page + 1} of {pages}</span>
            <button type="button" className={desk.linkButton} disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}>Next</button>
          </div>
        )}
      </section>
    </>
  );
}

function AddPanel({ onDone }: { onDone: (message: string) => void }) {
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [tags, setTags] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <div className={desk.card}>
      <p className={desk.hint}>Only add people who asked to get the newsletter.</p>
      <div className={styles.split}>
        <label><span>Email</span><input type="email" value={email} onChange={change => setEmail(change.target.value)} /></label>
        <label><span>Name (optional)</span><input value={name} onChange={change => setName(change.target.value)} /></label>
      </div>
      <label><span>Tags (optional, separated by commas)</span><input value={tags} onChange={change => setTags(change.target.value)} placeholder="alumni" /></label>
      <button type="button" className={desk.primary} disabled={busy || !email.includes('@')} onClick={() => {
        setBusy(true); setError('');
        api('newsletter/subscribers', { method: 'POST', body: { email, name, tags } })
          .then(() => onDone(`${email} added.`)).catch(problem => setError(problemText(problem))).finally(() => setBusy(false));
      }}>Add subscriber</button>
      {error && <p className={desk.errorText} role="alert">{error}</p>}
    </div>
  );
}

function ImportPanel({ onDone }: { onDone: (message: string) => void }) {
  const [rows, setRows] = useState<{ email: string; name: string }[]>([]);
  const [file, setFile] = useState('');
  const [tag, setTag] = useState('');
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const usable = rows.filter(row => looksLikeEmail(row.email));
  return (
    <div className={desk.card}>
      <p className={desk.hint}>Choose a CSV file, for example a Google Sheet downloaded as CSV. The email column is found by itself; a Name column is used when there is one. People who unsubscribed are never added back.</p>
      <label className={desk.fileButton}>
        <input type="file" accept=".csv,text/csv" onChange={change => {
          const chosen = change.target.files?.[0];
          if (!chosen) return;
          setError('');
          chosen.text().then(text => {
            const found = readSheet(text);
            if (!found.length) setError('No email addresses were found in that file.');
            setRows(found);
            setFile(chosen.name);
          });
        }} />
        <span>{file ? `Chosen: ${file}` : 'Choose CSV file'}</span>
      </label>
      {rows.length > 0 && <p className={desk.hint}><b>{usable.length}</b> email addresses found{rows.length > usable.length ? `, ${rows.length - usable.length} rows without a valid one will be skipped` : ''}. First: {usable.slice(0, 3).map(row => row.email).join(', ')}</p>}
      <label><span>Tag everyone in this file (optional)</span><input value={tag} onChange={change => setTag(change.target.value)} placeholder="for example innovade-2026" /></label>
      <label className="option"><input type="checkbox" checked={consent} onChange={() => setConsent(!consent)} /><span>These people agreed to get emails from MIBC</span></label>
      <button type="button" className={desk.primary} disabled={busy || !usable.length || !consent} onClick={() => {
        setBusy(true); setError('');
        api<{ added: number; existing: number; invalid: number }>('newsletter/subscribers/import', { method: 'POST', body: { rows: usable.slice(0, 5000), tag } })
          .then(result => onDone(`${plural(result.added, 'new subscriber')} added. ${result.existing} were already on the list${tag ? ' and got the tag' : ''}.`))
          .catch(problem => setError(problemText(problem))).finally(() => setBusy(false));
      }}>Import {usable.length ? usable.length.toLocaleString() : ''}</button>
      {usable.length > 5000 && <p className={desk.hint}>Only the first 5,000 are imported at a time. Import the file again for the rest.</p>}
      {error && <p className={desk.errorText} role="alert">{error}</p>}
    </div>
  );
}

// ---------- Newsletters ----------

function CampaignRow({ item, go }: { item: Campaign; go: (view: View) => void }) {
  const [label, tone] = STATE_LABEL[item.state];
  const sentLine = item.state === 'draft'
    ? `Last changed ${when(item.updatedAt)}`
    : item.state === 'scheduled'
      ? `Goes out ${when(item.sendAt)}`
      : `${item.stats.sent.toLocaleString()} of ${item.stats.total.toLocaleString()} sent · ${percent(item.stats.opened, item.stats.sent)}% opened · ${percent(item.stats.clicked, item.stats.sent)}% clicked`;
  return (
    <button type="button" className={styles.row} onClick={() => go({ tab: item.state === 'draft' || item.state === 'scheduled' ? 'edit' : 'report', id: item.id })}>
      <span className={styles.rowTop}><b>{item.subject || 'No subject yet'}</b><Badge tone={tone}>{label}</Badge></span>
      <span className={styles.meta}>{item.audience ? `Tag: ${item.audience}` : 'All subscribers'} · {sentLine}</span>
    </button>
  );
}

const STARTER_LIST = [
  ['event', 'Event announcement', 'Registration is open: date, venue and a Register button.'],
  ['roundup', 'Monthly roundup', 'What happened, what is next, and a Journal story.'],
  ['results', 'Results', 'Winners of an event and a link to the photos.'],
  ['blank', 'Blank', 'Start with an empty message.'],
] as const;

function Campaigns({ go }: { go: (view: View) => void }) {
  const [list, setList] = useState<Campaign[] | null>(null);
  const [choosing, setChoosing] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { api<{ campaigns: Campaign[] }>('newsletter/campaigns').then(data => setList(data.campaigns)).catch(problem => setError(problemText(problem))); }, []);
  const create = (template: string) => api<{ campaign: Campaign }>('newsletter/campaigns', { method: 'POST', body: { template } })
    .then(data => go({ tab: 'edit', id: data.campaign.id })).catch(problem => setError(problemText(problem)));
  return (
    <>
      <section className={desk.card}>
        <div className={styles.head}>
          <h2>Write a newsletter</h2>
          {!choosing && <button type="button" className={desk.primary} onClick={() => setChoosing(true)}>New newsletter</button>}
        </div>
        {choosing && (
          <div className={styles.starters}>
            {STARTER_LIST.map(([key, title, text]) => (
              <button key={key} type="button" className={styles.starter} onClick={() => void create(key)}><b>{title}</b><span>{text}</span></button>
            ))}
          </div>
        )}
        {error && <p className={desk.errorText} role="alert">{error}</p>}
      </section>
      <section className={desk.card}>
        <h2>All newsletters</h2>
        {!list && !error && <p className={desk.hint}>Loading…</p>}
        {list && !list.length && <p className={desk.hint}>Nothing written yet.</p>}
        <div className={styles.list}>{list?.map(item => <CampaignRow key={item.id} item={item} go={go} />)}</div>
      </section>
    </>
  );
}

// ---------- Editor ----------

function selectedLink(root: HTMLElement | null) {
  let node = window.getSelection()?.anchorNode ?? null;
  while (node && node !== root) {
    if (node instanceof HTMLAnchorElement) return node;
    node = node.parentNode;
  }
  return null;
}

const cleanUrl = (value: string | null) => {
  const text = (value ?? '').trim();
  if (!text) return null;
  if (/^mailto:/i.test(text)) return text;
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text)) return `mailto:${text}`;
  return /^https?:\/\//i.test(text) ? text : `https://${text}`;
};

function Editor({ id, go }: { id: number; go: (view: View) => void }) {
  const paper = useRef<HTMLDivElement>(null);
  const [campaign, setCampaign] = useState<Campaign | null>(null);
  const [subject, setSubject] = useState('');
  const [preheader, setPreheader] = useState('');
  const [audience, setAudience] = useState('');
  const [html, setHtml] = useState('');
  const [summary, setSummary] = useState<Summary | null>(null);
  const [saved, setSaved] = useState('');
  const [dirty, setDirty] = useState(false);
  const [previewHtml, setPreviewHtml] = useState('');
  const [size, setSize] = useState<'desktop' | 'phone'>('desktop');
  const [testTo, setTestTo] = useState('');
  const [mode, setMode] = useState<'now' | 'later'>('now');
  const [at, setAt] = useState('');
  const [busy, setBusy] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const version = useRef(0);

  useEffect(() => {
    api<{ campaign: Campaign }>(`newsletter/campaigns/${id}`).then(({ campaign: loaded }) => {
      if (loaded.state !== 'draft' && loaded.state !== 'scheduled') { go({ tab: 'report', id }); return; }
      setCampaign(loaded);
      setSubject(loaded.subject);
      setPreheader(loaded.preheader);
      setAudience(loaded.audience);
      setHtml(loaded.html);
      version.current = loaded.updatedAt;
      if (paper.current) paper.current.innerHTML = loaded.html;
    }).catch(problem => setError(problemText(problem)));
    api<Summary>('newsletter/summary').then(setSummary).catch(() => undefined);
    try { setTestTo(localStorage.getItem('mibc-newsletter-test') || ''); } catch { /* optional */ }
  }, [id, go]);

  // The paper is filled once the campaign loads and React has drawn it.
  useEffect(() => { if (campaign && paper.current && !paper.current.innerHTML) paper.current.innerHTML = html; }, [campaign, html]);

  const save = useCallback(async () => {
    if (!campaign || campaign.state !== 'draft') return;
    const content = paper.current?.innerHTML ?? html;
    try {
      const result = await api<{ updatedAt: number }>(`newsletter/campaigns/${id}`, { method: 'PUT', body: { subject, preheader, audience, html: content, updatedAt: version.current } });
      version.current = result.updatedAt;
      setDirty(false);
      setSaved(`Saved ${new Date(result.updatedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`);
    } catch (problem) {
      setError(problemText(problem));
    }
  }, [campaign, html, id, subject, preheader, audience]);

  useEffect(() => {
    if (!dirty) return undefined;
    setSaved('Saving…');
    const timer = setTimeout(() => void save(), 1200);
    return () => clearTimeout(timer);
  }, [dirty, save, subject, preheader, audience, html]);

  const changed = () => { setHtml(paper.current?.innerHTML ?? ''); setDirty(true); setPreviewHtml(''); };
  const command = (name: string, value?: string) => {
    paper.current?.focus();
    document.execCommand(name, false, value);
    changed();
  };
  const addLink = () => {
    const existing = selectedLink(paper.current);
    const url = cleanUrl(window.prompt('Link address (web page or email)', existing?.getAttribute('href') ?? 'https://'));
    if (!url) return;
    if (existing) { existing.setAttribute('href', url); changed(); return; }
    if (window.getSelection()?.isCollapsed) command('insertHTML', `<a href="${url.replace(/"/g, '&quot;')}">${url.replace(/</g, '&lt;')}</a>`);
    else command('createLink', url);
  };
  const addButton = () => {
    const label = window.prompt('Button text', 'Register now');
    if (!label) return;
    const url = cleanUrl(window.prompt('Where the button goes', 'https://'));
    if (!url) return;
    command('insertHTML', `<p><a data-btn href="${url.replace(/"/g, '&quot;')}">${label.replace(/</g, '&lt;')}</a></p><p><br></p>`);
  };
  const addImage = () => {
    const url = window.prompt('Picture address (a link that starts with https:// and ends in .jpg, .png or .webp)', 'https://');
    if (!url || !/^https:\/\/\S+$/.test(url.trim())) return;
    const alt = window.prompt('Describe the picture in a few words, for people who cannot see it', '') ?? '';
    command('insertHTML', `<img src="${url.trim().replace(/"/g, '&quot;')}" alt="${alt.replace(/"/g, '&quot;')}">`);
  };

  async function run(label: string, work: () => Promise<string | void>) {
    setBusy(label); setNotice(''); setError('');
    try {
      if (dirty) await save();
      const message = await work();
      if (message) setNotice(message);
    } catch (problem) {
      setError(problemText(problem));
    } finally {
      setBusy('');
    }
  }

  const showPreview = () => run('Drawing the preview', async () => {
    const result = await api<{ html: string }>('newsletter/preview', { method: 'POST', body: { subject, preheader, html: paper.current?.innerHTML ?? html } });
    setPreviewHtml(result.html);
  });
  const sendTest = () => run('Sending a test', async () => {
    try { localStorage.setItem('mibc-newsletter-test', testTo); } catch { /* optional */ }
    const result = await api<{ started: boolean }>(`newsletter/campaigns/${id}/test`, { method: 'POST', body: { to: testTo } });
    return `Test queued for ${testTo}. ${result.started || summary?.auto ? 'It arrives in a minute or two.' : 'Start the Mail sender on GitHub to send it.'}`;
  });
  const count = audience ? summary?.tags.find(item => item.tag === audience)?.count ?? 0 : summary?.counts.subscribed ?? 0;
  const left = summary ? Math.max(0, summary.quota.limit - summary.quota.used - 300) : null;
  const send = () => {
    const time = mode === 'later' ? new Date(at).getTime() : 0;
    if (mode === 'later' && !(time > Date.now() + 60_000)) { setError('Choose a time in the future'); return; }
    const question = mode === 'later'
      ? `Schedule this newsletter for ${when(time)}? It goes to everyone who is subscribed${audience ? ` with the tag "${audience}"` : ''} at that time.`
      : `Send this newsletter to ${plural(count, 'subscriber')} now?`;
    if (!window.confirm(question)) return;
    void run(mode === 'later' ? 'Scheduling' : 'Sending', async () => {
      const result = await api<{ campaign: Campaign; started?: boolean; scheduled?: boolean }>(`newsletter/campaigns/${id}/send`, { method: 'POST', body: { at: time || undefined } });
      if (result.scheduled) { setCampaign(result.campaign); return `Scheduled for ${when(result.campaign.sendAt)}.`; }
      go({ tab: 'report', id });
    });
  };
  const unschedule = () => run('Cancelling', async () => {
    const result = await api<{ campaign: Campaign }>(`newsletter/campaigns/${id}/unschedule`, { method: 'POST', body: {} });
    setCampaign(result.campaign);
    version.current = result.campaign.updatedAt;
    return 'Back to draft. You can edit it again.';
  });
  const remove = () => {
    if (!window.confirm('Delete this draft for good?')) return;
    void run('Deleting', async () => { await api(`newsletter/campaigns/${id}`, { method: 'DELETE' }); go({ tab: 'campaigns' }); });
  };

  if (error && !campaign) return <p className={desk.errorText} role="alert">{error}</p>;
  if (!campaign) return <p className={desk.hint}>Loading…</p>;
  const locked = campaign.state === 'scheduled';
  const ready = Boolean(subject.trim()) && !busy;

  return (
    <>
      <div className={styles.head}>
        <button type="button" className={desk.linkButton} onClick={() => go({ tab: 'campaigns' })}>All newsletters</button>
        <span className={styles.saved} role="status">{locked ? <Badge tone="warn">Scheduled for {when(campaign.sendAt)}</Badge> : saved}</span>
      </div>
      {locked && (
        <section className={desk.card}>
          <p className={desk.hint}>This newsletter goes out {when(campaign.sendAt)}, within five minutes of that time. To change it, cancel the schedule first.</p>
          <div className={desk.row}><button type="button" className={desk.secondary} disabled={Boolean(busy)} onClick={() => void unschedule()}>Cancel schedule and edit</button></div>
        </section>
      )}
      <section className={desk.card}>
        <h2>Email details</h2>
        <label><span>Subject</span><input value={subject} disabled={locked} maxLength={200} onChange={change => { setSubject(change.target.value); setDirty(true); }} /></label>
        <label><span>Preview text: the grey line inboxes show after the subject</span><input value={preheader} disabled={locked} maxLength={200} onChange={change => { setPreheader(change.target.value); setDirty(true); }} /></label>
        <label><span>Who gets it</span>
          <select value={audience} disabled={locked} onChange={change => { setAudience(change.target.value); setDirty(true); }}>
            <option value="">All subscribers ({(summary?.counts.subscribed ?? 0).toLocaleString()})</option>
            {summary?.tags.map(item => <option key={item.tag} value={item.tag}>Tag: {item.tag} ({item.count})</option>)}
          </select>
        </label>
      </section>

      <section className={desk.card} aria-label="Message">
        <h2>Message</h2>
        <div>
          {!locked && (
            <div className={styles.toolbar} role="toolbar" aria-label="Formatting">
              <button type="button" onMouseDown={event => event.preventDefault()} onClick={() => command('formatBlock', 'h1')} title="Big title">Title</button>
              <button type="button" onMouseDown={event => event.preventDefault()} onClick={() => command('formatBlock', 'h2')} title="Section heading">Heading</button>
              <button type="button" onMouseDown={event => event.preventDefault()} onClick={() => command('formatBlock', 'p')} title="Normal text">Text</button>
              <span className={styles.sep} />
              <button type="button" onMouseDown={event => event.preventDefault()} onClick={() => command('bold')} aria-label="Bold"><b>B</b></button>
              <button type="button" onMouseDown={event => event.preventDefault()} onClick={() => command('italic')} aria-label="Italic"><i>I</i></button>
              <button type="button" onMouseDown={event => event.preventDefault()} onClick={() => command('insertUnorderedList')}>• List</button>
              <button type="button" onMouseDown={event => event.preventDefault()} onClick={() => command('insertOrderedList')}>1. List</button>
              <span className={styles.sep} />
              <button type="button" onMouseDown={event => event.preventDefault()} onClick={addLink}>Link</button>
              <button type="button" onMouseDown={event => event.preventDefault()} onClick={addButton}>Button</button>
              <button type="button" onMouseDown={event => event.preventDefault()} onClick={addImage}>Picture</button>
              <button type="button" onMouseDown={event => event.preventDefault()} onClick={() => command('insertHorizontalRule')}>Line</button>
              <button type="button" onMouseDown={event => event.preventDefault()} onClick={() => command('removeFormat')}>Clear</button>
            </div>
          )}
          <div
            ref={paper}
            className={styles.paper}
            style={locked ? { borderRadius: 12, opacity: 0.85 } : undefined}
            contentEditable={!locked}
            suppressContentEditableWarning
            role="textbox"
            aria-multiline="true"
            aria-label="Newsletter message"
            onInput={changed}
            onPaste={event => {
              // Pasted text keeps its paragraphs but not the colours and fonts of where it came from.
              const text = event.clipboardData.getData('text/plain');
              if (!text || event.clipboardData.types.includes('text/html')) return;
              event.preventDefault();
              command('insertHTML', text.split(/\n{2,}/).map(block => `<p>${block.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/\n/g, '<br>')}</p>`).join(''));
            }}
          />
        </div>
        <p className={desk.hint}>Type {'{name}'} to greet each reader by first name (“there” when there is no name). To change a link or button, click it, then press Link. The footer with the unsubscribe link is added for you.</p>
      </section>

      <section className={desk.card}>
        <div className={styles.head}>
          <h2>Preview</h2>
          <div className={styles.previewBar}>
            <button type="button" className={desk.secondary} aria-pressed={size === 'desktop'} onClick={() => setSize('desktop')}>Computer</button>
            <button type="button" className={desk.secondary} aria-pressed={size === 'phone'} onClick={() => setSize('phone')}>Phone</button>
            <button type="button" className={desk.primary} disabled={Boolean(busy)} onClick={() => void showPreview()}>{previewHtml ? 'Refresh' : 'Show preview'}</button>
          </div>
        </div>
        {previewHtml && <iframe title="Newsletter preview" className={styles.frame} data-size={size} sandbox="" srcDoc={previewHtml} />}
      </section>

      <section className={desk.card}>
        <h2>Test, then send</h2>
        <label><span>Send a test to</span><input type="email" value={testTo} onChange={change => setTestTo(change.target.value)} placeholder="you@example.com" /></label>
        <div className={desk.row}><button type="button" className={desk.secondary} disabled={!ready || !testTo.includes('@')} onClick={() => void sendTest()}>Send test</button></div>
        {!locked && (
          <>
            <label className="option"><input type="radio" name="when" checked={mode === 'now'} onChange={() => setMode('now')} /><span>Send now</span></label>
            <label className="option"><input type="radio" name="when" checked={mode === 'later'} onChange={() => setMode('later')} /><span>Schedule for later</span></label>
            {mode === 'later' && <label><span>Date and time</span><input type="datetime-local" value={at} onChange={change => setAt(change.target.value)} /></label>}
            <p className={desk.hint}>
              Goes to <b>{plural(count, 'subscriber')}</b>.
              {left !== null && mode === 'now' && count > left ? ` About ${left.toLocaleString()} can go out today; the rest follow tomorrow, because event emails share the daily limit.` : ''}
              {' '}Sending takes about one email every 8 seconds.
            </p>
            <div className={desk.row}>
              <button type="button" className={desk.primary} disabled={!ready || !count} onClick={send}>{mode === 'later' ? 'Schedule' : `Send to ${count.toLocaleString()}`}</button>
              <button type="button" className={desk.danger} disabled={Boolean(busy)} onClick={remove}>Delete draft</button>
            </div>
          </>
        )}
        {busy && <p className={desk.hint} role="status">{busy}…</p>}
        {notice && <p className={desk.success} role="status">{notice}</p>}
        {error && <p className={desk.errorText} role="alert">{error}</p>}
      </section>
    </>
  );
}

// ---------- Report ----------

const PEOPLE_TABS = [['all', 'Everyone'], ['opened', 'Opened'], ['clicked', 'Clicked'], ['unopened', 'Not opened'], ['failed', 'Failed'], ['unsubscribed', 'Unsubscribed']] as const;

function Report({ id, go }: { id: number; go: (view: View) => void }) {
  const [data, setData] = useState<{ campaign: Campaign; links: { url: string; clicks: number }[] } | null>(null);
  const [show, setShow] = useState<(typeof PEOPLE_TABS)[number][0]>('all');
  const [people, setPeople] = useState<{ people: Person[]; total: number } | null>(null);
  const [page, setPage] = useState(0);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => api<{ campaign: Campaign; links: { url: string; clicks: number }[] }>(`newsletter/campaigns/${id}`)
    .then(result => {
      if (result.campaign.state === 'draft' || result.campaign.state === 'scheduled') go({ tab: 'edit', id });
      else setData(result);
    }).catch(problem => setError(problemText(problem))), [id, go]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    if (data?.campaign.state !== 'running') return undefined;
    const timer = setInterval(() => { if (document.visibilityState === 'visible') void load(); }, 5000);
    return () => clearInterval(timer);
  }, [data?.campaign.state, load]);
  useEffect(() => {
    api<{ people: Person[]; total: number }>(`newsletter/campaigns/${id}/people?show=${show}&page=${page}`).then(setPeople).catch(() => undefined);
  }, [id, show, page, data?.campaign.stats.sent]);

  const act = (action: string) => {
    setBusy(true); setError('');
    api<{ campaign: Campaign }>(`newsletter/campaigns/${id}/${action}`, { method: 'POST', body: {} })
      .then(() => load()).catch(problem => setError(problemText(problem))).finally(() => setBusy(false));
  };
  const duplicate = () => api<{ campaign: Campaign }>('newsletter/campaigns', { method: 'POST', body: { copyOf: id } })
    .then(result => go({ tab: 'edit', id: result.campaign.id })).catch(problem => setError(problemText(problem)));

  if (error && !data) return <p className={desk.errorText} role="alert">{error}</p>;
  if (!data) return <p className={desk.hint}>Loading…</p>;
  const { campaign, links } = data;
  const { stats } = campaign;
  const [label, tone] = STATE_LABEL[campaign.state];
  const funnel = [['Sent', stats.sent, stats.total], ['Opened', stats.opened, stats.sent], ['Clicked', stats.clicked, stats.sent]] as const;
  const pages = Math.max(1, Math.ceil((people?.total ?? 0) / 50));

  return (
    <>
      <div className={styles.head}>
        <button type="button" className={desk.linkButton} onClick={() => go({ tab: 'campaigns' })}>All newsletters</button>
        <Badge tone={tone}>{label}</Badge>
      </div>
      <section className={desk.card}>
        <h2>{campaign.subject}</h2>
        <p className={desk.hint}>{campaign.audience ? `Tag: ${campaign.audience}` : 'All subscribers'} · started {when(campaign.startedAt)} by {campaign.createdBy}</p>
        {campaign.state === 'running' && <p className={desk.hint}>Sending now: {stats.waiting.toLocaleString()} still waiting. This page updates by itself.</p>}
        {campaign.lastError && <p className={desk.errorText}>{campaign.lastError}</p>}
        <div className={desk.row}>
          {campaign.state === 'running' && <button type="button" className={desk.secondary} disabled={busy} onClick={() => act('pause')}>Pause</button>}
          {campaign.state === 'paused' && <button type="button" className={desk.primary} disabled={busy} onClick={() => act('resume')}>Resume</button>}
          {stats.failed > 0 && <button type="button" className={desk.secondary} disabled={busy} onClick={() => act('retry')}>Send failed again</button>}
          <button type="button" className={desk.secondary} onClick={() => void duplicate()}>Duplicate</button>
        </div>
        {error && <p className={desk.errorText} role="alert">{error}</p>}
      </section>

      <div className={styles.tiles}>
        <div className={styles.tile}><b>{stats.sent.toLocaleString()}</b><span>Delivered to the mail server</span><small>of {stats.total.toLocaleString()}</small></div>
        <div className={styles.tile}><b>{percent(stats.opened, stats.sent)}%</b><span>Opened</span><small>{plural(stats.opened, 'person')}</small></div>
        <div className={styles.tile}><b>{percent(stats.clicked, stats.sent)}%</b><span>Clicked</span><small>{plural(stats.clicked, 'person')}</small></div>
        <div className={styles.tile}><b>{stats.unsubscribed.toLocaleString()}</b><span>Unsubscribed</span><small>{percent(stats.unsubscribed, stats.sent)}%</small></div>
        <div className={styles.tile}><b>{stats.failed.toLocaleString()}</b><span>Failed</span><small>Addresses that bounce leave the list</small></div>
        <div className={styles.tile}><b>{stats.skipped.toLocaleString()}</b><span>Skipped</span><small>Left before it was their turn</small></div>
      </div>

      <section className={desk.card}>
        <h2>From sent to clicked</h2>
        <div className={styles.funnel}>
          {funnel.map(([name, value, base]) => (
            <div key={name} className={styles.funnelRow}>
              <span>{name}</span>
              <span className={styles.track} role="img" aria-label={`${name}: ${value} of ${base}`}><i style={{ width: `${percent(value, base)}%` }} /></span>
              <b>{value.toLocaleString()}</b>
            </div>
          ))}
        </div>
        <p className={desk.hint}>Opens are an estimate: Apple Mail opens every email by itself, and some programs block pictures. Clicks are the surer sign.</p>
      </section>

      {links.length > 0 && (
        <section className={desk.card}>
          <h2>Links clicked</h2>
          <table className={styles.table}>
            <thead><tr><th>Link</th><th>Clicks</th></tr></thead>
            <tbody>{links.map(link => <tr key={link.url}><td><a href={link.url} target="_blank" rel="noopener noreferrer" style={{ color: 'inherit' }}>{link.url.replace(/^https?:\/\//, '')}</a></td><td>{link.clicks}</td></tr>)}</tbody>
          </table>
        </section>
      )}

      <section className={desk.card}>
        <h2>People</h2>
        <div className={styles.filters}>
          {PEOPLE_TABS.map(([key, name]) => <button key={key} type="button" aria-pressed={show === key} onClick={() => { setShow(key); setPage(0); }}>{name}</button>)}
        </div>
        <div className={styles.list}>
          {people && !people.people.length && <p className={desk.hint}>Nobody here.</p>}
          {people?.people.map(person => (
            <div key={person.email} className={styles.row}>
              <span className={styles.rowTop}><b>{person.email}</b><Badge tone={person.status === 'sent' ? 'good' : person.status === 'failed' ? 'bad' : undefined}>{person.status}</Badge></span>
              <span className={styles.meta}>
                {[person.name, person.opened_at ? `opened ${when(person.opened_at)}` : '', person.clicks ? plural(person.clicks, 'click') : '', person.error ?? ''].filter(Boolean).join(' · ') || 'Not opened yet'}
              </span>
            </div>
          ))}
        </div>
        {pages > 1 && (
          <div className={styles.pager}>
            <button type="button" className={desk.linkButton} disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</button>
            <span>Page {page + 1} of {pages}</span>
            <button type="button" className={desk.linkButton} disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}>Next</button>
          </div>
        )}
      </section>
    </>
  );
}
