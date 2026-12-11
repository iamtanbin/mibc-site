// Checks the finished build in out/: every website page, every organizer tool page,
// the error page, and the no em dash rule for website copy.
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';

const out = f => new URL(`../out/${f}`, import.meta.url);
const site = readdirSync(new URL('../site/', import.meta.url)).filter(f => f.endsWith('.html'));
const pages = site.map(f => (f === '10-home.html' ? 'index.html' : f));
const tools = ['admin/index.html', 'ticketmanagement/index.html', 'case/index.html', 'casemanagement/index.html', '404.html'];

for (const f of [...pages, ...tools]) assert.ok(existsSync(out(f)), `Missing from the build: ${f}`);
for (const f of pages) {
  const html = readFileSync(out(f), 'utf8');
  assert.match(html, /<html lang="en"/, `${f} needs lang="en"`);
  assert.doesNotMatch(html, /<nav class="concepts"/, `${f} still has the design page switcher`);
  assert.ok(!html.includes('—'), `${f} contains an em dash`);
}
for (const f of tools.slice(0, 4)) assert.match(readFileSync(out(f), 'utf8'), /noindex/, `${f} must stay out of search results`);
assert.match(readFileSync(out('robots.txt'), 'utf8'), /Disallow: \//);
console.log(`Site checks passed: ${pages.length} website pages and ${tools.length} tool pages.`);
