// Copies the club website from site/ into out/ after the Next.js build of the organizer tools.
// The home page (site/10-home.html) becomes out/index.html. Edit the site in site/, see site/WEBSITE.md.
import { readFileSync, writeFileSync, mkdirSync, readdirSync, statSync, cpSync } from 'node:fs';
import { join } from 'node:path';
import { build, transform } from 'esbuild';

const SRC = 'site';
const OUT = 'out';
const PAGE = /^(10-home|about|events|event-[a-z-]+|people|subeb|hall-of-fame|ebm-[a-z-]+|journal|article|faculty-advisor|partners|story|newsletter|contact)\.html$/;

mkdirSync(OUT, { recursive: true });
const pages = readdirSync(SRC).filter(f => PAGE.test(f));
for (const page of pages) {
  // Drop the design-review page switcher if a page still carries one.
  // The home page is published as index.html, so links to 10-home.html point at the site root instead.
  const html = readFileSync(join(SRC, page), 'utf8')
    .replace(/<nav class="concepts"[\s\S]*?<\/nav>\s*/g, '')
    .replace(/((?:\.\.\/)*)10-home\.html/g, (_, up) => up || './');
  writeFileSync(join(OUT, page === '10-home.html' ? 'index.html' : page), html);
}
for (const dir of ['a', 'p', 'share']) cpSync(join(SRC, dir), join(OUT, dir), { recursive: true });
mkdirSync(join(OUT, 'people'), { recursive: true });
cpSync(join(SRC, 'people/share.js'), join(OUT, 'people/share.js'));
// The help bubble (components/support) and the newsletter Join boxes (a/newsletter.js) work on every public page.
await build({
  entryPoints: { chat: 'components/support/widget.tsx' },
  outdir: join(OUT, 'a'),
  bundle: true,
  // Full minify here would shorten the chat's CSS module class names to one letter (.c, .i), which then
  // restyle the site's own classes with the same name (it squeezed the Journal date bar).
  // So class names stay long (support_mark) and the script is shrunk in a second step below.
  minifyWhitespace: true,
  minifySyntax: true,
  format: 'iife',
  jsx: 'automatic',
  loader: { '.module.css': 'local-css' },
  external: ['/images/*'],
  define: { 'process.env.NODE_ENV': '"production"' },
  logLevel: 'warning',
});
const chatJs = join(OUT, 'a/chat.js');
writeFileSync(chatJs, (await transform(readFileSync(chatJs, 'utf8'), { minify: true, loader: 'js' })).code);
const addChat = (file, up) => {
  const html = readFileSync(file, 'utf8');
  writeFileSync(file, html.replace('</body>', () => `<link rel="stylesheet" href="${up}a/chat.css"><script src="${up}a/chat.js" defer></script><script src="${up}a/newsletter.js" defer></script>\n</body>`));
};
for (const page of pages) addChat(join(OUT, page === '10-home.html' ? 'index.html' : page), '');
for (const page of readdirSync(join(OUT, 'p'))) addChat(join(OUT, 'p', page), '../');
const count = d => readdirSync(d).reduce((n, f) => n + (statSync(join(d, f)).isDirectory() ? count(join(d, f)) : 1), 0);
console.log(`Website copied: ${pages.length} pages, ${count(OUT)} files in out/.`);
