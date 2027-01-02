// Checks the finished build in out/: every website page, every organizer tool page,
// the error page, and the no em dash rule for website copy.
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';

const out = f => new URL(`../out/${f}`, import.meta.url);
const site = readdirSync(new URL('../site/', import.meta.url)).filter(f => f.endsWith('.html'));
const pages = site.map(f => (f === '10-home.html' ? 'index.html' : f));
const tools = ['admin/index.html', 'ticketmanagement/index.html', 'case/index.html', 'casemanagement/index.html', 'organizer/index.html', 'organizer/emails/index.html', 'organizer/team/index.html', 'organizer/journal/index.html', '404.html'];

for (const f of [...pages, ...tools]) assert.ok(existsSync(out(f)), `Missing from the build: ${f}`);
for (const f of pages) {
  const html = readFileSync(out(f), 'utf8');
  assert.match(html, /<html lang="en"/, `${f} needs lang="en"`);
  assert.doesNotMatch(html, /<nav class="concepts"/, `${f} still has the design page switcher`);
  assert.ok(!html.includes('—'), `${f} contains an em dash`);
}
for (const f of pages) assert.match(readFileSync(out(f), 'utf8'), /a\/chat\.js/, `${f} is missing the help bubble`);
// Every local link and picture on the website pages must exist in the build.
const memberPages = readdirSync(out('p/')).map(f => `p/${f}`);
for (const f of [...pages, ...memberPages]) {
  const html = readFileSync(out(f), 'utf8');
  for (const [, value] of html.matchAll(/\s(?:href|src)="([^"]+)"/g)) {
    const path = value.split(/[?#]/)[0];
    if (!path || /^([a-z]+:|\/\/|\$\{)/i.test(value) || path.includes('${')) continue;
    const target = new URL(path, new URL(`../out/${f}`, import.meta.url));
    const file = decodeURIComponent(target.pathname.replace(/^\/([A-Za-z]:)/, '$1'));
    assert.ok(existsSync(file) || existsSync(`${file}index.html`), `${f} links to a missing file: ${value}`);
  }
}
for (const f of tools.slice(0, -1)) assert.match(readFileSync(out(f), 'utf8'), /noindex/, `${f} must stay out of search results`);
assert.match(readFileSync(out('robots.txt'), 'utf8'), /Disallow: \//);
console.log(`Site checks passed: ${pages.length} website pages and ${tools.length} tool pages.`);
