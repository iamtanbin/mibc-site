'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '@/components/ticketing/api';
import desk from '@/components/ticketing/ticketing.module.css';
import { RichEditor, upload } from './rich-editor';
import styles from './journal.module.css';

// The Journal: write a story, put the stories in order, publish.
// The address says which screen is open: #new, #<story number>, or the list.

type Row = { id: number; title: string; section: string; cover: string; coverAlt: string; publishedAt: number | null; updatedAt: number; url: string | null };
type Lists = { drafts: Row[]; published: Row[] };
type Form = { title: string; dek: string; body: string; cover: string; coverAlt: string; credit: string; section: string; author: string };
type Story = Row & Form & { status: 'draft' | 'published' };

const SECTIONS = ['News', 'Features', 'Guides', 'Opinion'];
const MAX_TITLE = 90;
const MAX_DEK = 220;
const EMPTY: Form = { title: '', dek: '', body: '', cover: '', coverAlt: '', credit: '', section: 'News', author: 'MIBC Editorial Team' };
const DHAKA = { timeZone: 'Asia/Dhaka' } as const;
const day = (value: number) => new Date(value).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', ...DHAKA });
const edited = (value: number) => (day(value) === day(Date.now()) ? 'today' : day(value));
const problemText = (problem: unknown) => (problem instanceof Error ? problem.message : 'Something went wrong. Try again.');
const formOf = (story: Story): Form => ({ title: story.title, dek: story.dek, body: story.body, cover: story.cover, coverAlt: story.coverAlt, credit: story.credit, section: story.section, author: story.author });

export function JournalScreen() {
  const [open, setOpen] = useState<string | null>(null);
  const unsaved = useRef(false);

  useEffect(() => {
    let shown = window.location.hash;
    const update = () => {
      // The browser's Back button must not throw away writing either.
      if (unsaved.current && !window.confirm('Leave without saving? Your changes will be lost.')) {
        window.history.replaceState(null, '', shown || window.location.pathname);
        return;
      }
      unsaved.current = false;
      shown = window.location.hash;
      setOpen(/^#(new|\d+)$/.test(shown) ? shown.slice(1) : '');
      window.scrollTo({ top: 0 });
    };
    const warn = (event: BeforeUnloadEvent) => { if (unsaved.current) event.preventDefault(); };
    update();
    window.addEventListener('hashchange', update);
    window.addEventListener('beforeunload', warn);
    return () => { window.removeEventListener('hashchange', update); window.removeEventListener('beforeunload', warn); };
  }, []);

  if (open === null) return null;
  return open ? <Write key={open} id={open === 'new' ? null : Number(open)} unsaved={unsaved} /> : <Stories />;
}

// ---------- Stories ----------

function Stories() {
  const [lists, setLists] = useState<Lists | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');

  useEffect(() => { api<Lists>('journal/stories').then(setLists).catch(problem => setError(problemText(problem))); }, []);

  async function act(work: () => Promise<unknown>, message = '') {
    setBusy(true);
    setError('');
    setDone('');
    try {
      await work();
      setLists(await api<Lists>('journal/stories'));
      setDone(message);
    } catch (problem) { setError(problemText(problem)); } finally { setBusy(false); }
  }
  const post = (row: Row, action: string, body?: unknown) => api(`journal/stories/${row.id}/${action}`, { method: 'POST', body });
  const remove = (row: Row) => {
    if (window.confirm(`Delete "${row.title}"? This cannot be undone.`)) void act(() => api(`journal/stories/${row.id}`, { method: 'DELETE' }), 'Draft deleted.');
  };

  const about = (row: Row, detail: string, top = false) => (
    <a className={styles.about} href={`#${row.id}`}>
      {row.cover ? <img src={row.cover} alt="" /> : <span className={styles.blank}>No photo</span>}
      <span>
        <b>{row.title}</b>
        <small>{row.section}, {detail}</small>
        {top && <small className={styles.top}>Top story</small>}
      </span>
    </a>
  );

  return (
    <div className={styles.screen}>
      <div className={styles.head}>
        <h1>Journal</h1>
        <a className={`${desk.primary} ${styles.button}`} href="#new">Write a story</a>
      </div>
      {error && <p className={desk.errorText} role="alert">{error}</p>}
      <p className={desk.success} role="status" hidden={!done}>{done}</p>
      {!lists && !error && <p className={desk.hint}>Loading…</p>}
      {lists && (
        <>
          <section className={desk.card}>
            <h2>Drafts</h2>
            {!lists.drafts.length && <p className={desk.hint}>No drafts.</p>}
            <ul className={styles.list}>
              {lists.drafts.map(row => (
                <li key={row.id}>
                  {about(row, `edited ${edited(row.updatedAt)}`)}
                  <div className={styles.tools}>
                    <button type="button" className={desk.primary} disabled={busy} aria-label={`Publish ${row.title}`} onClick={() => void act(() => post(row, 'publish'), 'Published. It is now the top story.')}>Publish</button>
                    <button type="button" className={desk.danger} disabled={busy} aria-label={`Delete ${row.title}`} onClick={() => remove(row)}>Delete</button>
                  </div>
                </li>
              ))}
            </ul>
          </section>
          <section className={desk.card}>
            <h2>Published</h2>
            {lists.published.length
              ? <p className={desk.hint}>Readers see them in this order. Use the arrows to arrange them.</p>
              : <p className={desk.hint}>Nothing published yet. Until you publish a story, the Journal shows the sample stories.</p>}
            <ol className={styles.list}>
              {lists.published.map((row, index) => (
                <li key={row.id}>
                  {about(row, day(row.publishedAt ?? row.updatedAt), index === 0)}
                  <div className={styles.tools}>
                    <button type="button" className={`${desk.secondary} ${styles.arrow}`} disabled={busy || index === 0} aria-label={`Move ${row.title} up`} onClick={() => void act(() => post(row, 'move', { direction: 'up' }))}>↑</button>
                    <button type="button" className={`${desk.secondary} ${styles.arrow}`} disabled={busy || index === lists.published.length - 1} aria-label={`Move ${row.title} down`} onClick={() => void act(() => post(row, 'move', { direction: 'down' }))}>↓</button>
                    <button type="button" className={desk.secondary} disabled={busy} aria-label={`Unpublish ${row.title}`} onClick={() => void act(() => post(row, 'unpublish'), 'Unpublished. It is back in your drafts.')}>Unpublish</button>
                  </div>
                </li>
              ))}
            </ol>
          </section>
        </>
      )}
    </div>
  );
}

// ---------- Write ----------

function Write({ id: opened, unsaved }: { id: number | null; unsaved: { current: boolean } }) {
  const id = useRef(opened);
  const [form, setForm] = useState<Form | null>(opened ? null : EMPTY);
  const [live, setLive] = useState<string | null>(null); // The public address while it is published.
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [done, setDone] = useState('');
  const [preview, setPreview] = useState(false);
  const picker = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!opened) return;
    api<{ story: Story }>(`journal/stories/${opened}`)
      .then(({ story }) => { setForm(formOf(story)); setLive(story.status === 'published' ? story.url : null); })
      .catch(problem => setError(problemText(problem)));
  }, [opened]);

  const change = useCallback((part: Partial<Form>) => {
    unsaved.current = true;
    setDone('');
    setForm(old => old && { ...old, ...part });
  }, [unsaved]);
  const write = useCallback((body: string) => change({ body }), [change]);

  async function run(name: string, work: () => Promise<void>) {
    setBusy(name);
    setError('');
    setDone('');
    try { await work(); } catch (problem) { setError(problemText(problem)); } finally { setBusy(''); }
  }

  async function save() {
    const { story } = await api<{ story: Story }>(id.current ? `journal/stories/${id.current}` : 'journal/stories', { method: id.current ? 'PUT' : 'POST', body: form });
    unsaved.current = false;
    if (!id.current) {
      id.current = story.id;
      window.history.replaceState(null, '', `#${story.id}`); // So a reload opens this story again.
    }
    return story.id;
  }
  const saveOnly = () => run('save', async () => { await save(); setDone(live ? 'Saved. Readers see the changes now.' : 'Draft saved.'); });
  const publish = () => run('publish', async () => {
    const saved = await save();
    const { story } = await api<{ story: Story }>(`journal/stories/${saved}/publish`, { method: 'POST' });
    setLive(story.url);
    setDone('Published. It is now the top story.');
  });
  const showPreview = () => run('preview', async () => {
    const { article } = await api<{ article: unknown }>('journal/preview', { method: 'POST', body: form });
    // The story page inside the preview frame reads this.
    (window as unknown as { MIBC_PREVIEW?: unknown }).MIBC_PREVIEW = article;
    setPreview(true);
  });
  const addCover = (file?: File) => file && run('cover', async () => { change({ cover: new URL(await upload(file)).pathname }); });

  if (!form) return error ? <><p className={desk.errorText} role="alert">{error}</p><a className={desk.linkButton} href="#">All stories</a></> : <p className={desk.hint}>Loading…</p>;
  const left = (max: number, text: string) => `${max - text.length} ${max - text.length === 1 ? 'letter' : 'letters'} left`;

  return (
    <div className={`${styles.screen} ${styles.write}`}>
      <a className={`${desk.linkButton} ${styles.back}`} href="#">All stories</a>
      <div className={styles.head}>
        <h1>{opened || live ? 'Edit story' : 'Write a story'}</h1>
        <div className={styles.actions}>
          <button type="button" className={desk.secondary} disabled={Boolean(busy)} onClick={() => void showPreview()}>{busy === 'preview' ? 'Opening…' : 'Preview'}</button>
          <button type="button" className={live ? desk.primary : desk.secondary} disabled={Boolean(busy)} onClick={() => void saveOnly()}>{busy === 'save' ? 'Saving…' : live ? 'Save changes' : 'Save draft'}</button>
          {!live && <button type="button" className={desk.primary} disabled={Boolean(busy)} onClick={() => void publish()}>{busy === 'publish' ? 'Publishing…' : 'Publish'}</button>}
        </div>
      </div>
      <div className={styles.messages}>
        {error && <p className={desk.errorText} role="alert">{error}</p>}
        <p className={desk.success} role="status">{done}</p>
        {live && <p className={desk.hint}>This story is published. <a href={live} target="_blank" rel="noopener">Open it on the website</a></p>}
      </div>

      <div className={styles.columns}>
        <div className={styles.main}>
          <label><span>Headline</span><textarea aria-label="Headline" aria-describedby="title-left" className={styles.headline} rows={2} maxLength={MAX_TITLE} value={form.title} onChange={event => change({ title: event.target.value.replace(/\n/g, ' ') })} /><small id="title-left">{left(MAX_TITLE, form.title)}</small></label>
          <label><span>Summary</span><textarea aria-label="Summary" aria-describedby="dek-left" className={styles.summary} rows={3} maxLength={MAX_DEK} value={form.dek} onChange={event => change({ dek: event.target.value.replace(/\n/g, ' ') })} /><small id="dek-left">Shown under the headline and when the link is shared. {left(MAX_DEK, form.dek)}</small></label>
          <div className={styles.story}>
            <span>Story</span>
            <RichEditor docKey={opened ?? 'new'} initial={form.body} spacing="spaced" label="Story" story onChange={write} />
            <small>You can write here or paste from Google Docs.</small>
          </div>
        </div>
        <section className={`${desk.card} ${styles.side}`} aria-label="Photo and details">
          <div className={styles.cover}>
            <span>Cover photo</span>
            {form.cover ? <img src={form.cover} alt={form.coverAlt} /> : <div className={styles.noCover}>No photo yet</div>}
            <button type="button" className={desk.secondary} disabled={Boolean(busy)} onClick={() => picker.current?.click()}>{busy === 'cover' ? 'Adding the photo…' : form.cover ? 'Change photo' : 'Add photo'}</button>
            <input ref={picker} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={event => { void addCover(event.target.files?.[0]); event.target.value = ''; }} />
          </div>
          <label><span>Describe the photo</span><input maxLength={200} value={form.coverAlt} placeholder="A speaker on stage" onChange={event => change({ coverAlt: event.target.value })} /></label>
          <label><span>Photo credit</span><input maxLength={120} value={form.credit} placeholder="Who took it" onChange={event => change({ credit: event.target.value })} /></label>
          <label><span>Section</span><select value={form.section} onChange={event => change({ section: event.target.value })}>{SECTIONS.map(name => <option key={name}>{name}</option>)}</select></label>
          <label><span>Written by</span><input maxLength={80} value={form.author} onChange={event => change({ author: event.target.value })} /></label>
        </section>
      </div>
      {preview && <Preview onClose={() => setPreview(false)} />}
    </div>
  );
}

// The real story page in a frame, showing what is written so far.
function Preview({ onClose }: { onClose: () => void }) {
  const box = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    box.current?.showModal();
    document.documentElement.style.overflow = 'hidden';
    return () => { document.documentElement.style.overflow = ''; };
  }, []);
  return (
    <dialog ref={box} className={styles.preview} aria-label="Preview" onClose={onClose}>
      <div className={styles.previewBar}><b>Preview</b><span>Only you can see this.</span><button type="button" className={desk.secondary} onClick={() => box.current?.close()}>Close preview</button></div>
      <iframe src="/article?preview=1" title="Story preview" />
    </dialog>
  );
}
