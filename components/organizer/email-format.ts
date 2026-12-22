// Turns anything written or pasted in the email editor into the small set of
// formatting every inbox shows the same way. Google Docs, Word and web pages all
// describe bold, lists and spacing differently; this reads what they mean and
// writes it once, cleanly. worker/email-html.mjs allows exactly this set.

/** letter: a new line is a new line, like Gmail. spaced: every paragraph has space under it. */
export type Spacing = 'letter' | 'spaced';

type Marks = { b?: boolean; i?: boolean; u?: boolean; s?: boolean; sup?: 'sup' | 'sub'; color?: string; bg?: string; size?: number; href?: string; btn?: boolean; pre?: boolean };
type Run = { html: string; marks: Marks; br?: boolean };
type Block = { kind: 'p' | 'h' | 'other'; html: string; align?: string; blank?: boolean; before: boolean; after: boolean };
type Context = { base: number; paste: boolean; spacing: Spacing };

const SKIP = new Set(['SCRIPT', 'STYLE', 'META', 'LINK', 'TITLE', 'TEMPLATE', 'NOSCRIPT', 'SVG', 'IFRAME', 'OBJECT', 'BUTTON', 'INPUT', 'SELECT', 'TEXTAREA']);
const BLOCKS = 'p,div,ul,ol,li,table,h1,h2,h3,h4,h5,h6,blockquote,hr,pre,section,article';
const GAP = 6; // Space above or below a pasted paragraph that counts as a gap, in pixels.

const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function pixels(value: string | undefined): number | null {
  const match = /^(-?[\d.]+)(px|pt)?$/.exec((value ?? '').trim());
  return match ? Number(match[1]) * (match[2] === 'pt' ? 4 / 3 : 1) : null;
}

function rgb(value: string): number[] | null {
  const hex = /^#([0-9a-f]{6})$/i.exec(value.trim());
  if (hex) return [0, 2, 4].map(at => parseInt(hex[1].slice(at, at + 2), 16));
  const match = /^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)(?:[\s,/]+([\d.]+))?/.exec(value);
  return match && match[4] !== '0' ? [Number(match[1]), Number(match[2]), Number(match[3])] : null;
}
const hex = (color: number[]) => `#${color.map(part => part.toString(16).padStart(2, '0')).join('')}`;

/** Fixes the address of a link, or returns null when it is not one. */
export function cleanUrl(value: string | null | undefined) {
  const text = (value ?? '').trim();
  if (!text || /\s/.test(text)) return null;
  if (/^mailto:/i.test(text)) return text;
  if (/^[^\s@/]+@[^\s@/]+\.[^\s@/]+$/.test(text)) return `mailto:${text}`;
  if (/^[a-z][a-z0-9+.-]*:(?!\d)/i.test(text) && !/^https?:\/\//i.test(text)) return null;
  const url = /^https?:\/\//i.test(text) ? text : `https://${text}`;
  try {
    const parsed = new URL(url);
    // Google wraps the links of a published document in its own redirect.
    const inner = parsed.hostname === 'www.google.com' && parsed.pathname === '/url' ? parsed.searchParams.get('q') : null;
    if (inner && /^https?:\/\//i.test(inner)) return inner;
    return parsed.hostname.includes('.') || parsed.hostname === 'localhost' ? url : null;
  } catch { return null; }
}

function marksFor(el: HTMLElement, from: Marks, context: Context): Marks {
  const marks = { ...from };
  const { style, tagName: tag } = el;
  if (tag === 'B' || tag === 'STRONG' || tag === 'TH') marks.b = true;
  if (tag === 'I' || tag === 'EM') marks.i = true;
  if (tag === 'U' || tag === 'INS') marks.u = true;
  if (tag === 'S' || tag === 'STRIKE' || tag === 'DEL') marks.s = true;
  if (tag === 'SUP' || style.verticalAlign === 'super') marks.sup = 'sup';
  if (tag === 'SUB' || style.verticalAlign === 'sub') marks.sup = 'sub';
  // Styles beat tags: Google Docs wraps everything it copies in a <b> that is not bold.
  const weight = style.fontWeight;
  if (weight) marks.b = weight === 'bold' || weight === 'bolder' || Number(weight) >= 600;
  if (style.fontStyle) marks.i = style.fontStyle === 'italic';
  const line = `${style.textDecoration} ${style.textDecorationLine}`;
  if (line.includes('underline')) marks.u = true;
  if (line.includes('line-through')) marks.s = true;
  if (/^pre/.test(style.whiteSpace) || tag === 'PRE') marks.pre = true;
  else if (style.whiteSpace === 'normal') marks.pre = false;

  const fill = style.backgroundColor ? rgb(style.backgroundColor) : null;
  if (style.backgroundColor && !el.matches('td,th')) marks.bg = fill && Math.min(...fill) < 250 ? hex(fill) : undefined;
  const raw = style.color || (tag === 'FONT' ? el.getAttribute('color') ?? '' : '');
  if (raw) {
    const color = rgb(raw);
    const plain = !color || Math.max(...color) < 70; // Black and near black are the normal colour.
    const invisible = color && Math.min(...color) > 225 && !marks.bg; // White text on a white email.
    marks.color = plain || invisible ? undefined : hex(color);
  }
  const named = tag === 'FONT' ? { 1: 13, 2: 13, 3: context.base, 4: 19, 5: 19, 6: 26, 7: 26 }[Number(el.getAttribute('size'))] : undefined;
  const size = named && named !== context.base ? named : pixels(style.fontSize);
  if (named === context.base) marks.size = undefined;
  else if (size) {
    const ratio = named ? named / 15 : size / context.base;
    marks.size = ratio >= 1.6 ? 26 : ratio >= 1.15 ? 19 : ratio <= 0.88 ? 13 : undefined;
  }
  if (tag === 'A') {
    const href = cleanUrl(el.getAttribute('href'));
    if (href) { marks.href = href; marks.btn = el.hasAttribute('data-btn'); }
  }
  return marks;
}

const LINK = /(https?:\/\/[^\s<>"]+[^\s<>".,;:!?)\]'])/;

function textRuns(text: string, marks: Marks): Run[] {
  const lines = marks.pre ? text.replace(/\r/g, '').split('\n') : [text.replace(/[\t\n\r ]+/g, ' ')];
  return lines.flatMap((line, index) => {
    const runs: Run[] = index ? [{ html: '<br>', marks: {}, br: true }] : [];
    if (!line) return runs;
    const parts = marks.href ? [line] : line.split(LINK);
    parts.forEach((part, at) => {
      if (!part) return;
      const html = escape(part.replace(/\t/g, '    ')).replace(/ {2,}/g, gap => `${'&nbsp;'.repeat(gap.length - 1)} `).replace(/\u00a0/g, '&nbsp;');
      runs.push({ html, marks: at % 2 ? { ...marks, href: part } : marks });
    });
    return runs;
  });
}

function writeMarks(html: string, marks: Marks, heading: boolean) {
  const style = [
    marks.color && !marks.href ? `color:${marks.color}` : '',
    marks.bg ? `background-color:${marks.bg}` : '',
    marks.size && !heading && !marks.btn ? `font-size:${marks.size}px` : '',
  ].filter(Boolean).join(';');
  let out = style ? `<span style="${style}">${html}</span>` : html;
  if (marks.sup) out = `<${marks.sup}>${out}</${marks.sup}>`;
  if (marks.s) out = `<s>${out}</s>`;
  if (marks.u && !marks.href) out = `<u>${out}</u>`;
  if (marks.i) out = `<em>${out}</em>`;
  if (marks.b && !heading && !marks.btn) out = `<strong>${out}</strong>`;
  return out;
}

/** Joins runs, so neighbouring text with the same look shares one tag. */
function writeRuns(runs: Run[], heading = false) {
  const list = runs.slice();
  while (list.length && (list[0].br || !list[0].html.trim())) list.shift();
  while (list.length && (list[list.length - 1].br || !list[list.length - 1].html.trim())) list.pop();
  const keyOf = (run: Run) => (run.br ? 'br' : JSON.stringify([run.marks.b, run.marks.i, run.marks.u, run.marks.s, run.marks.sup, run.marks.color, run.marks.bg, run.marks.size].map(part => part || 0)));
  const linkOf = (run: Run) => (run.br ? '' : run.marks.href ?? '');
  let html = '';
  for (let at = 0; at < list.length;) {
    const href = linkOf(list[at]);
    const { btn } = list[at].marks;
    let inner = '';
    while (at < list.length && linkOf(list[at]) === href) {
      const key = keyOf(list[at]);
      const { marks, br } = list[at];
      let text = '';
      while (at < list.length && keyOf(list[at]) === key && linkOf(list[at]) === href) { text += list[at].html; at += 1; }
      inner += br || !text.trim() ? text : writeMarks(text, marks, heading);
    }
    html += href ? `<a ${btn ? 'data-btn ' : ''}href="${escape(href)}">${inner}</a>` : inner;
  }
  return html;
}

function alignOf(el: HTMLElement, from?: string) {
  const align = el.style.textAlign || el.getAttribute('align') || '';
  if (/^(center|right|justify)$/.test(align)) return align;
  return /^(left|start)$/.test(align) ? undefined : from;
}

function picture(el: HTMLElement): string {
  const src = el.getAttribute('src') ?? '';
  if (!/^https?:\/\//i.test(src)) return '';
  const width = Math.round(pixels(el.style.width) ?? Number(el.getAttribute('width')) ?? 0);
  return `<img src="${escape(src)}" alt="${escape(el.getAttribute('alt') ?? '')}"${width > 0 ? ` width="${Math.min(width, 560)}"` : ''}>`;
}

const gapOf = (value: string, normal: boolean, enough = GAP) => { const size = pixels(value); return size === null ? normal : size >= enough; };

function readBlocks(parent: Node, from: Marks, context: Context, align?: string): Block[] {
  const blocks: Block[] = [];
  let runs: Run[] = [];
  const flush = (kind: 'p' | 'h' = 'p', tag = 'p', before = false, after = false, lineAlign = align) => {
    const breaks = runs.filter(run => run.br).length;
    const html = writeRuns(runs, kind === 'h');
    if (html) blocks.push({ kind, html: `<${tag}${lineAlign ? ` style="text-align:${lineAlign}"` : ''}>${html}</${tag}>`, align: lineAlign, before, after });
    else for (let count = 0; count < breaks; count += 1) blocks.push({ kind: 'p', html: '<p><br></p>', blank: true, before: false, after: false });
    runs = [];
  };

  const visit = (node: Node, marks: Marks) => {
    if (node.nodeType === Node.TEXT_NODE) {
      const text = node.textContent ?? '';
      if (!runs.length && !text.replace(/[\t\n\r ]+/g, '') && !marks.pre) return;
      runs.push(...textRuns(text, marks));
      return;
    }
    if (!(node instanceof Element) || SKIP.has(node.tagName.toUpperCase())) return;
    const el = node as HTMLElement;
    const tag = el.tagName;
    if (tag === 'BR') { runs.push({ html: '<br>', marks: {}, br: true }); return; }
    if (tag === 'IMG') { const html = picture(el); if (html) runs.push({ html, marks: { href: marks.href } }); return; }
    const next = marksFor(el, marks, context);
    if (!el.matches(BLOCKS)) {
      // An inline tag around whole paragraphs, like the one Google Docs adds.
      el.childNodes.forEach(child => visit(child, next));
      return;
    }

    flush();
    if (tag === 'HR') { blocks.push({ kind: 'other', html: '<hr>', before: false, after: false }); return; }
    if (tag === 'UL' || tag === 'OL') {
      const html = readList(el, next, context);
      const last = [...el.querySelectorAll('p')].pop();
      if (html) blocks.push({ kind: 'other', html, before: gapOf(el.style.marginTop, true), after: gapOf(el.style.marginBottom, true) || Boolean(last && gapOf(last.style.marginBottom, false)) });
      return;
    }
    if (tag === 'TABLE') { blocks.push({ kind: 'other', html: readTable(el as HTMLTableElement, next, context), before: true, after: true }); return; }
    const lineAlign = alignOf(el, align);
    if (tag === 'BLOCKQUOTE') {
      const inner = readBlocks(el, next, context, lineAlign);
      const html = arrange(inner, context);
      // The browser's own indent is a blockquote without a border.
      if (html) blocks.push(...(/none/.test(el.style.border) ? inner : [{ kind: 'other' as const, html: `<blockquote>${html}</blockquote>`, before: true, after: true }]));
      return;
    }
    const heading = /^H[1-6]$/.test(tag);
    if (el.querySelector(BLOCKS)) { blocks.push(...readBlocks(el, next, context, lineAlign)); return; }
    el.childNodes.forEach(child => visit(child, next));
    const spaced = tag === 'P' || heading;
    if (!runs.length && tag === 'P') runs.push({ html: '<br>', marks: {}, br: true });
    if (runs.length && runs.every(run => run.br || !run.html.replace(/&nbsp;|\s/g, ''))) runs = [{ html: '<br>', marks: {}, br: true }];
    flush(heading ? 'h' : 'p', heading ? `h${Math.min(3, Number(tag[1]))}` : 'p', gapOf(el.style.marginTop, spaced), heading ? gapOf(el.style.marginBottom, false, 16) : gapOf(el.style.marginBottom, spaced), lineAlign); // Headings have their own small space below.
  };
  parent.childNodes.forEach(child => visit(child, from));
  flush();
  return blocks;
}

function readList(list: HTMLElement, marks: Marks, context: Context): string {
  const items: string[] = [];
  for (const child of [...list.children] as HTMLElement[]) {
    if (child.tagName === 'UL' || child.tagName === 'OL') {
      // Google Docs puts an inner list beside its item. Email programs want it inside.
      const inner = readList(child, marks, context);
      if (inner) items.push(`${items.pop() ?? ''}${inner}`);
      continue;
    }
    const blocks = readBlocks(child, marksFor(child, marks, context), context).filter(block => !block.blank);
    let html = '';
    blocks.forEach((block, index) => {
      const text = block.kind === 'p' ? block.html.replace(/^<p[^>]*>|<\/p>$/g, '') : block.html;
      html += `${index && block.kind === 'p' && blocks[index - 1].kind === 'p' ? '<br>' : ''}${text}`;
    });
    if (html || !context.paste) items.push(html || '<br>');
  }
  const tag = list.tagName.toLowerCase();
  const start = Number(list.getAttribute('start'));
  return items.length ? `<${tag}${tag === 'ol' && start > 1 ? ` start="${start}"` : ''}>${items.map(item => `<li>${item}</li>`).join('')}</${tag}>` : '';
}

function readTable(table: HTMLTableElement, marks: Marks, context: Context): string {
  const rows = [...table.rows].map(row => `<tr>${[...row.cells].map(cell => {
    const fill = cell.style.backgroundColor ? rgb(cell.style.backgroundColor) : null;
    const align = alignOf(cell);
    const border = cell.style.borderTopStyle || cell.style.borderLeftStyle;
    const bare = border === 'none' || pixels(cell.style.borderTopWidth) === 0;
    const style = [bare ? 'border:0' : '', fill && Math.min(...fill) < 250 ? `background-color:${hex(fill)}` : '', align ? `text-align:${align}` : ''].filter(Boolean).join(';');
    const blocks = readBlocks(cell, cell.tagName === 'TH' ? { ...marks, b: false } : marksFor(cell, marks, context), context);
    const html = blocks.length === 1 && blocks[0].kind === 'p' && !blocks[0].align ? blocks[0].html.replace(/^<p>|<\/p>$/g, '') : arrange(blocks, context);
    const tag = cell.tagName.toLowerCase();
    return `<${tag}${cell.colSpan > 1 ? ` colspan="${cell.colSpan}"` : ''}${cell.rowSpan > 1 ? ` rowspan="${cell.rowSpan}"` : ''}${style ? ` style="${style}"` : ''}>${html || '<br>'}</${tag}>`;
  }).join('')}</tr>`).join('');
  return rows ? `<table><tbody>${rows}</tbody></table>` : '';
}

/** Puts blocks together. Pasted spacing is turned into this editor's kind of spacing. */
function arrange(blocks: Block[], { paste, spacing }: Context): string {
  if (!paste) return blocks.map(block => block.html).join('');
  const list = blocks.slice();
  while (list[0]?.blank) list.shift();
  while (list[list.length - 1]?.blank) list.pop();
  const out: Block[] = [];
  list.forEach((block, index) => {
    const previous = list[index - 1];
    if (spacing === 'letter') {
      if (previous && !previous.blank && !block.blank && (previous.after || block.before)) out.push({ kind: 'p', html: '<p><br></p>', blank: true, before: false, after: false });
      if (!(block.blank && out[out.length - 1]?.blank)) out.push(block);
      return;
    }
    if (block.blank) return;
    const last = out[out.length - 1];
    // Lines that sat together stay together, inside one paragraph.
    if (previous && !previous.blank && last?.kind === 'p' && block.kind === 'p' && last.align === block.align && !previous.after && !block.before) {
      out[out.length - 1] = { ...last, html: `${last.html.replace(/<\/p>$/, '')}<br>${block.html.replace(/^<p[^>]*>/, '')}` };
    } else out.push({ ...block });
  });
  return out.map(block => block.html).join('');
}

/** The text size most of a pasted document uses, so its headings and notes keep their relative size. */
function commonSize(root: HTMLElement): number {
  const counts = new Map<number, number>();
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const text = walker.currentNode.textContent?.trim() ?? '';
    const sized = walker.currentNode.parentElement?.closest<HTMLElement>('[style*="font-size"]');
    const size = pixels(sized?.style.fontSize);
    if (text && size) counts.set(size, (counts.get(size) ?? 0) + text.length);
  }
  return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 15;
}

/** Reads clipboard HTML. The parsed page is never shown, so nothing in it can run. */
export function fromPaste(html: string, spacing: Spacing): string {
  const { body } = new DOMParser().parseFromString(html, 'text/html');
  const context: Context = { base: commonSize(body), paste: true, spacing };
  return arrange(readBlocks(body, {}, context), context);
}

export function fromText(text: string, spacing: Spacing): string {
  const box = document.createElement('div');
  for (const line of text.replace(/\r\n?/g, '\n').split('\n')) {
    const row = document.createElement('div');
    if (line.trim()) row.textContent = line; else row.append(document.createElement('br'));
    box.append(row);
  }
  const context: Context = { base: 15, paste: true, spacing };
  return arrange(readBlocks(box, {}, context), context);
}

/** What the editor holds, cleaned the same way, ready to save, preview or send. */
export function fromEditor(root: HTMLElement, spacing: Spacing): string {
  const context: Context = { base: spacing === 'letter' ? 15 : 16, paste: false, spacing };
  return arrange(readBlocks(root, {}, context), context);
}
