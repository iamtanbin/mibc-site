'use client';

import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState, type ReactNode } from 'react';
import { api, eventHeaders } from '@/components/ticketing/api';
import desk from '@/components/ticketing/ticketing.module.css';
import { cleanUrl, fromEditor, fromPaste, fromText, type Spacing } from './email-format';
import styles from './rich-editor.module.css';

// The writing box for every email and Journal story: works like Gmail and keeps the formatting of
// text pasted from Google Docs. What it holds is always the clean set of
// formatting from email-format.ts.

export type EditorHandle = { insert: (html: string) => void; set: (html: string) => void };
type Props = {
  /** Changes when a different message is loaded, which refills the editor. */
  docKey: string | number;
  initial: string;
  spacing: Spacing;
  label: string;
  /** Text that pasting a whole draft should replace instead of adding to. */
  starter?: string;
  fields?: [string, string][];
  disabled?: boolean;
  /** For Journal stories: only the formatting the story page shows. */
  story?: boolean;
  onChange: (html: string) => void;
};

const COLOURS = [['#a52c35', 'Crimson'], ['#c2410c', 'Orange'], ['#a16207', 'Gold'], ['#15803d', 'Green'], ['#1d4ed8', 'Blue'], ['#7e22ce', 'Purple'], ['#6b7280', 'Grey']];
const FILLS = [['#fff2a8', 'Yellow'], ['#ffd9d9', 'Pink'], ['#d9f2df', 'Green'], ['#dbe8ff', 'Blue']];
const ICONS: Record<string, ReactNode> = {
  undo: <path d="M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3" />,
  redo: <path d="m15 14 5-5-5-5M20 9H10a6 6 0 0 0 0 12h3" />,
  bullets: <path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01" />,
  numbers: <path d="M10 6h10M10 12h10M10 18h10M4 4.5 5.5 4v4M4 14.2c.3-1.6 2.6-1.4 2.4 0-.1.8-2.4 2.8-2.4 2.8h2.6" />,
  left: <path d="M4 6h16M4 12h10M4 18h13" />,
  center: <path d="M4 6h16M7 12h10M5.5 18h13" />,
  right: <path d="M4 6h16M10 12h10M7 18h13" />,
  less: <path d="M4 5h16M11 10h9M11 14h9M4 19h16M7.5 9.5 5 12l2.5 2.5" />,
  more: <path d="M4 5h16M11 10h9M11 14h9M4 19h16M5 9.5 7.5 12 5 14.5" />,
  quote: <path d="M5 5v14M10 8h10M10 12h10M10 16h6" />,
  link: <path d="M10 14a4 4 0 0 0 6 .4l3-3a4 4 0 0 0-5.700-5.700l-1 1M14 10a4 4 0 0 0-6-.4l-3 3a4 4 0 0 0 5.700 5.700l1-1" />,
  button: <path d="M5 8h14a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2ZM8 12h8" />,
  picture: <path d="M5 4h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1ZM4 16l4.500-4.500L14 17l2.500-2.500L20 18M15 9h.01" />,
  line: <path d="M4 12h16" />,
  clear: <path d="M6 5h12M12 5l-2.500 14M16 15l4 4M20 15l-4 4" />,
};
const Icon = ({ name }: { name: string }) => <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{ICONS[name]}</svg>;

const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const problemText = (problem: unknown) => (problem instanceof Error ? problem.message : 'The picture could not be added');
const isGooglePicture = (src: string) => /^https:\/\/[^/]+\.googleusercontent\.com\//.test(src);

/** Phone photos are far larger than an email needs, so they are made smaller first. */
async function shrink(file: Blob): Promise<Blob> {
  if (file.type === 'image/gif') return file;
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) throw new Error('Use a JPG, PNG, GIF or WebP picture');
  const scale = Math.min(1, 1200 / bitmap.width);
  if (scale === 1 && file.size < 400_000 && /png|jpeg/.test(file.type)) return file;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const paint = canvas.getContext('2d')!;
  paint.fillStyle = '#ffffff';
  paint.fillRect(0, 0, canvas.width, canvas.height);
  paint.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) => { canvas.toBlob(blob => (blob ? resolve(blob) : reject(new Error('The picture could not be read'))), 'image/jpeg', 0.86); });
}

/** `ready` pictures are already the right size. */
export async function upload(file: Blob, ready = false): Promise<string> {
  const small = ready ? file : await shrink(file);
  const response = await fetch('/api/tm/emails/image', { method: 'POST', credentials: 'same-origin', headers: { ...eventHeaders(), 'content-type': small.type }, body: small });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'The picture could not be added');
  return data.url;
}

/** The story page has its own colours, sizes and alignment. */
const storyOnly = (html: string) => html.replace(/ style="[^"]*"/g, '').replace(/<(\/?)h1\b/g, '<$1h2');

export const RichEditor = forwardRef<EditorHandle, Props>(function RichEditor({ docKey, initial, spacing, label, starter, fields, disabled, story, onChange }, handle) {
  const paper = useRef<HTMLDivElement>(null);
  const range = useRef<Range | null>(null);
  const target = useRef<HTMLAnchorElement | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const [on, setOn] = useState<Record<string, boolean>>({});
  const [block, setBlock] = useState('p');
  const [menu, setMenu] = useState<'' | 'colour' | 'link' | 'button'>('');
  const [linkText, setLinkText] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');

  const emit = useCallback(() => { if (paper.current) { const html = fromEditor(paper.current, spacing); onChange(story ? storyOnly(html) : html); } }, [onChange, spacing, story]);

  // The message is put in when it is first shown or replaced, never while typing.
  const first = useRef(initial);
  first.current = initial;
  useEffect(() => { if (paper.current) paper.current.innerHTML = first.current; range.current = null; }, [docKey]);

  // Remembers where the cursor was while the toolbar is used, and lights up its buttons.
  useEffect(() => {
    const track = () => {
      const selection = window.getSelection();
      if (!paper.current || !selection?.rangeCount || !paper.current.contains(selection.anchorNode)) return;
      range.current = selection.getRangeAt(0).cloneRange();
      const state = (name: string) => { try { return document.queryCommandState(name); } catch { return false; } };
      setOn(Object.fromEntries(['bold', 'italic', 'underline', 'strikeThrough', 'insertUnorderedList', 'insertOrderedList', 'justifyCenter', 'justifyRight'].map(name => [name, state(name)])));
      const node = selection.anchorNode;
      setBlock((node instanceof Element ? node : node?.parentElement)?.closest('h1,h2,h3')?.tagName.toLowerCase() ?? 'p');
    };
    document.addEventListener('selectionchange', track);
    return () => document.removeEventListener('selectionchange', track);
  }, []);

  const restore = useCallback(() => {
    const box = paper.current;
    if (!box) return;
    box.focus({ preventScroll: true });
    const selection = window.getSelection();
    let spot = range.current;
    if (!spot || !box.contains(spot.startContainer)) {
      spot = document.createRange();
      spot.selectNodeContents(box);
      spot.collapse(false);
    }
    selection?.removeAllRanges();
    selection?.addRange(spot);
  }, []);

  const command = useCallback((name: string, value?: string) => {
    restore();
    document.execCommand('styleWithCSS', false, 'false');
    document.execCommand(name, false, value);
    emit();
  }, [emit, restore]);

  const insert = useCallback((html: string) => command('insertHTML', html), [command]);

  // Pictures from Google Docs live at addresses that stop working, so they are copied to the club's storage.
  const keepPictures = useCallback(async () => {
    const pictures = [...(paper.current?.querySelectorAll('img') ?? [])].filter(img => isGooglePicture(img.src));
    if (!pictures.length) return;
    setNote(`Saving ${pictures.length === 1 ? 'the picture' : `${pictures.length} pictures`} from the document…`);
    let lost = 0;
    for (const img of pictures) {
      try { img.src = (await api<{ url: string }>('emails/image', { method: 'POST', body: { url: img.src } })).url; } catch { img.remove(); lost += 1; }
    }
    setNote('');
    if (lost) setError(`${lost === 1 ? 'One picture' : `${lost} pictures`} could not be copied from the document. Add ${lost === 1 ? 'it' : 'them'} with the Picture button.`);
    emit();
  }, [emit]);

  const addPicture = useCallback(async (file: Blob | undefined) => {
    if (!file) return;
    setError('');
    setNote('Adding the picture…');
    try { insert(`<img src="${escape(await upload(file))}" alt="">`); } catch (problem) { setError(problemText(problem)); } finally { setNote(''); }
  }, [insert]);

  useImperativeHandle(handle, () => ({
    insert,
    set: html => { if (paper.current) { paper.current.innerHTML = html; range.current = null; emit(); } },
  }), [emit, insert]);

  const openLink = (kind: 'link' | 'button') => {
    const node = range.current?.commonAncestorContainer;
    const link = (node instanceof Element ? node : node?.parentElement)?.closest('a') ?? null;
    target.current = link;
    setLinkText(link?.textContent ?? range.current?.toString() ?? '');
    setLinkUrl(link?.getAttribute('href')?.replace(/^mailto:/, '') ?? '');
    setError('');
    setMenu(link?.hasAttribute('data-btn') ? 'button' : kind);
  };
  const applyLink = () => {
    const url = cleanUrl(linkUrl);
    if (!url) { setError('Type a full web address or email address'); return; }
    const text = linkText.trim() || linkUrl.trim();
    setError('');
    setMenu('');
    const link = target.current;
    if (link && paper.current?.contains(link)) {
      link.setAttribute('href', url);
      if (link.textContent !== text) link.textContent = text;
      emit();
    } else if (menu === 'link' && range.current && !range.current.collapsed && range.current.toString() === linkText) command('createLink', url);
    else insert(`<a ${menu === 'button' ? 'data-btn ' : ''}href="${escape(url)}">${escape(text)}</a>${menu === 'button' ? '' : '&nbsp;'}`);
  };
  const removeLink = () => {
    const link = target.current;
    if (link) { link.replaceWith(...link.childNodes); emit(); }
    setMenu('');
  };

  const tool = (name: string, title: string, face: ReactNode, action = () => command(name)) => (
    <button key={name + title} type="button" title={title} aria-label={title} aria-pressed={name in on ? on[name] : undefined} onMouseDown={event => event.preventDefault()} onClick={action}>{face}</button>
  );
  const pick = (title: string, value: string, options: [string, string][], action: (value: string) => void) => (
    <select aria-label={title} title={title} value={value} onChange={change => action(change.target.value)}>
      {options.map(([key, name]) => <option key={key} value={key}>{name}</option>)}
    </select>
  );

  return (
    <div className={styles.editor}>
      {!disabled && (
        <div className={styles.bar}>
          <div className={styles.toolbar} role="toolbar" aria-label="Formatting">
            {tool('undo', 'Undo', <Icon name="undo" />)}
            {tool('redo', 'Redo', <Icon name="redo" />)}
            <span className={styles.sep} />
            {pick('Text style', block, [['p', 'Normal text'], ...(story ? [] : [['h1', 'Title']] as [string, string][]), ['h2', 'Heading'], ['h3', 'Small heading']], value => command('formatBlock', value))}
            {!story && pick('Text size', '', [['', 'Size'], ['2', 'Small'], ['3', 'Normal'], ['5', 'Large'], ['6', 'Huge']], value => value && command('fontSize', value))}
            <span className={styles.sep} />
            {tool('bold', 'Bold (Ctrl+B)', <b>B</b>)}
            {tool('italic', 'Italic (Ctrl+I)', <i>I</i>)}
            {!story && tool('underline', 'Underline (Ctrl+U)', <u>U</u>)}
            {!story && tool('strikeThrough', 'Strikethrough', <s>S</s>)}
            {!story && <button type="button" title="Text colour" aria-label="Text colour" aria-expanded={menu === 'colour'} onMouseDown={event => event.preventDefault()} onClick={() => setMenu(menu === 'colour' ? '' : 'colour')}><span className={styles.colour}>A</span></button>}
            <span className={styles.sep} />
            {tool('insertUnorderedList', 'Bulleted list', <Icon name="bullets" />)}
            {tool('insertOrderedList', 'Numbered list', <Icon name="numbers" />)}
            {(on.insertUnorderedList || on.insertOrderedList) && tool('outdent', 'Indent less', <Icon name="less" />)}
            {(on.insertUnorderedList || on.insertOrderedList) && tool('indent', 'Indent more', <Icon name="more" />)}
            {!story && tool('justifyLeft', 'Align left', <Icon name="left" />)}
            {!story && tool('justifyCenter', 'Align centre', <Icon name="center" />)}
            {!story && tool('justifyRight', 'Align right', <Icon name="right" />)}
            <span className={styles.sep} />
            {tool('link', 'Link (Ctrl+K)', <Icon name="link" />, () => openLink('link'))}
            {!story && tool('button', 'Add a button', <Icon name="button" />, () => openLink('button'))}
            {tool('picture', 'Add a picture', <Icon name="picture" />, () => picker.current?.click())}
            {tool('quote', 'Quote', <Icon name="quote" />, () => command('formatBlock', 'blockquote'))}
            {!story && tool('insertHorizontalRule', 'Dividing line', <Icon name="line" />)}
            {tool('clear', 'Remove formatting', <Icon name="clear" />, () => { command('removeFormat'); command('formatBlock', 'p'); })}
            {fields && pick('Fill in for each person', '', [['', 'Insert detail'], ...fields], value => value && insert(value))}
          </div>
          {menu === 'colour' && (
            <div className={styles.panel}>
              <div className={styles.swatches}><span>Text</span>
                <button type="button" aria-label="Normal text colour" title="Normal" style={{ background: '#1f1f1f' }} onMouseDown={event => event.preventDefault()} onClick={() => { command('foreColor', '#000000'); setMenu(''); }} />
                {COLOURS.map(([value, name]) => <button key={value} type="button" aria-label={`${name} text`} title={name} style={{ background: value }} onMouseDown={event => event.preventDefault()} onClick={() => { command('foreColor', value); setMenu(''); }} />)}
              </div>
              <div className={styles.swatches}><span>Highlight</span>
                <button type="button" aria-label="No highlight" title="None" style={{ background: '#ffffff' }} onMouseDown={event => event.preventDefault()} onClick={() => { command('hiliteColor', '#ffffff'); setMenu(''); }} />
                {FILLS.map(([value, name]) => <button key={value} type="button" aria-label={`${name} highlight`} title={name} style={{ background: value }} onMouseDown={event => event.preventDefault()} onClick={() => { command('hiliteColor', value); setMenu(''); }} />)}
              </div>
            </div>
          )}
          {(menu === 'link' || menu === 'button') && (
            <div className={styles.panel} onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); applyLink(); } if (event.key === 'Escape') setMenu(''); }}>
              <label><span>{menu === 'button' ? 'Words on the button' : 'Text to show'}</span><input value={linkText} onChange={change => setLinkText(change.target.value)} placeholder={menu === 'button' ? 'Register now' : ''} /></label>
              <label><span>Goes to</span><input value={linkUrl} onChange={change => setLinkUrl(change.target.value)} placeholder="https://" inputMode="url" autoCapitalize="none" autoFocus /></label>
              <div className={styles.actions}>
                <button type="button" className={desk.primary} onClick={applyLink}>{target.current ? 'Save' : menu === 'button' ? 'Add button' : 'Add link'}</button>
                {target.current && <button type="button" className={desk.secondary} onClick={removeLink}>Remove link</button>}
                <button type="button" className={desk.secondary} onClick={() => setMenu('')}>Cancel</button>
              </div>
            </div>
          )}
        </div>
      )}
      <input ref={picker} type="file" accept="image/png,image/jpeg,image/gif,image/webp" hidden onChange={change => { void addPicture(change.target.files?.[0]); change.target.value = ''; }} />
      <div
        ref={paper}
        className={styles.paper}
        data-spacing={spacing}
        data-story={story || undefined}
        data-locked={disabled || undefined}
        contentEditable={!disabled}
        suppressContentEditableWarning
        role="textbox"
        aria-multiline="true"
        aria-label={label}
        onFocus={() => document.execCommand('defaultParagraphSeparator', false, 'p')}
        onInput={emit}
        onClick={event => { if ((event.target as Element).closest('a')) event.preventDefault(); }}
        onKeyDown={event => {
          if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); openLink('link'); }
          if (event.key === 'Tab' && (on.insertUnorderedList || on.insertOrderedList)) { event.preventDefault(); command(event.shiftKey ? 'outdent' : 'indent'); }
        }}
        onDrop={event => {
          const file = [...event.dataTransfer.files].find(item => item.type.startsWith('image/'));
          if (file) { event.preventDefault(); void addPicture(file); }
        }}
        onPaste={event => {
          event.preventDefault();
          setError('');
          const { clipboardData: data } = event;
          const rich = data.getData('text/html');
          const plain = data.getData('text/plain');
          const file = [...data.files].find(item => item.type.startsWith('image/'));
          if (file && !plain.trim()) { void addPicture(file); return; }
          const pasted = rich ? fromPaste(rich, spacing) : fromText(plain, spacing);
          const html = story ? storyOnly(pasted) : pasted;
          if (!html) return;
          // A whole draft pasted over the untouched starting text replaces it.
          const whole = /<\/(p|h[1-3]|ul|ol|table)>[\s\S]*<(p|h[1-3]|ul|ol|table)\b/.test(html);
          if (starter && whole && paper.current && fromEditor(paper.current, spacing) === starter) {
            const all = document.createRange();
            all.selectNodeContents(paper.current);
            range.current = all;
          }
          // One short line joins the sentence it is pasted into.
          const single = html.match(/^<p>((?:(?!<\/p>)[\s\S])*)<\/p>$/);
          if (rich.includes('data:image')) setError('A picture in that text could not be pasted. Add it with the Picture button.');
          insert(single ? single[1] : html);
          void keepPictures();
        }}
      />
      {note && <p className={desk.hint} role="status">{note}</p>}
      {error && <p className={desk.errorText} role="alert">{error}</p>}
    </div>
  );
});
