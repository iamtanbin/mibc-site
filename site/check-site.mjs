// Checks the site pages in a real browser at desktop (1440px) and phone (390px) width:
// script and console errors, failed requests, broken images, sideways scrolling, and links to missing files.
// Needs the local server: start "landing-concepts" from ..\.claude\launch.json (port 8810).
//   node check-site.mjs                  every site page (about 2 minutes)
//   node check-site.mjs partners about   only these pages (quick check)
import { createRequire } from 'node:module';
import { readdirSync, existsSync } from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium } = require('C:/Users/tanbi/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');

const SITE = /^(10-home|about|events|event-[a-z-]+|people|subeb|ebm-[a-z-]+|journal|article|faculty-advisor|partners|story)\.html$/;
const wanted = process.argv.slice(2).map(p => p.replace(/\.html$/, ''));
const pages = wanted.length ? wanted : readdirSync('.').filter(f => SITE.test(f)).map(f => f.replace('.html', ''));
const sizes = [{ width: 1440, height: 900 }, { width: 390, height: 844 }];
const links = new Set();
const problems = [];

const browser = await chromium.launch({ channel: 'msedge', headless: true });
for (const viewport of sizes) {
  const ctx = await browser.newContext({ viewport });
  for (const p of pages) {
    const page = await ctx.newPage();
    const errs = [];
    page.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text().slice(0, 160)); });
    page.on('pageerror', e => errs.push('script: ' + e.message.slice(0, 160)));
    page.on('response', r => { if (r.status() >= 400 && r.url().includes('localhost')) errs.push(r.status() + ' ' + r.url().replace('http://localhost:8810/', '')); });
    await page.goto(`http://localhost:8810/${p}.html`, { waitUntil: 'networkidle', timeout: 30000 }).catch(e => errs.push('load: ' + e.message.slice(0, 100)));
    await page.waitForTimeout(600);
    const info = await page.evaluate(async () => {
      for (let y = 0; y < document.documentElement.scrollHeight; y += innerHeight) { scrollTo(0, y); await new Promise(r => setTimeout(r, 40)); }
      const wide = [...document.querySelectorAll('body *')].filter(e => e.getBoundingClientRect().right > innerWidth + 2)
        .slice(0, 3).map(e => e.tagName.toLowerCase() + (typeof e.className === 'string' && e.className ? '.' + e.className.split(' ')[0] : ''));
      return { overflow: document.documentElement.scrollWidth > innerWidth + 1, sw: document.documentElement.scrollWidth, wide,
        broken: [...document.images].filter(i => i.complete && !i.naturalWidth && i.src && !i.src.startsWith('data:')).map(i => i.getAttribute('src')),
        hrefs: [...document.querySelectorAll('a[href]')].map(a => a.getAttribute('href')) };
    });
    info.hrefs.forEach(h => links.add(h));
    const issues = [...new Set(errs)];
    if (info.overflow) issues.push(`scrolls sideways (${info.sw}px wide): ${info.wide.join(', ')}`);
    if (info.broken.length) issues.push('broken images: ' + info.broken.join(', '));
    if (issues.length) problems.push(`${viewport.width}px ${p}:\n  - ${issues.join('\n  - ')}`);
    await page.close();
  }
  await ctx.close();
}
await browser.close();

const missing = [...new Set([...links].filter(h => !/^(https?:|mailto:|tel:|#|javascript:)/.test(h)).map(h => h.split(/[#?]/)[0]).filter(Boolean))].filter(h => !existsSync(h));
if (missing.length) problems.push('Links to missing files: ' + missing.join(', '));
console.log(`Checked ${pages.length} page(s) at 1440px and 390px.`);
console.log(problems.length ? problems.join('\n') : 'No problems found.');
