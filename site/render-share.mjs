// Turns story.html into the share pictures: share/<slug>.jpg (1080 x 1920 story) and share/<slug>-og.jpg (1200 x 630 link preview).
// Run after node build-people.mjs, from this folder: node render-share.mjs
// One or a few people only: node render-share.mjs sub-01 sub-02
// Needs Chrome or Edge installed (set CHROME_PATH if it is somewhere unusual). Serves this folder itself on a spare port.
import { createServer } from 'node:http';
import { readFileSync, writeFileSync, existsSync, mkdtempSync, rmSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { join, extname, normalize } from 'node:path';
import { tmpdir } from 'node:os';

const root = process.cwd();
const slugs = [...readFileSync('story.html', 'utf8').matchAll(/<figure data-f="([^"]+)"/g)].map(m => m[1]);
const only = process.argv.slice(2);
const todo = only.length ? slugs.filter(s => only.includes(s)) : slugs;
if (!todo.length) throw new Error(only.length ? `No one called ${only.join(', ')} in story.html` : 'story.html has no people: run node build-people.mjs first');

const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
const server = createServer((req, res) => {
  const file = join(root, normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^([/\\])+/, ''));
  if (!file.startsWith(root) || !existsSync(file)) { res.writeHead(404).end(); return; }
  res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream' }).end(readFileSync(file));
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;

const chrome = [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  process.env.LOCALAPPDATA && join(process.env.LOCALAPPDATA, 'Google/Chrome/Application/chrome.exe'), 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(p => p && existsSync(p));
if (!chrome) throw new Error('Chrome not found: set CHROME_PATH');
const profile = mkdtempSync(join(tmpdir(), 'mibc-share-'));
const proc = spawn(chrome, ['--headless=new', `--user-data-dir=${profile}`, '--remote-debugging-port=0', '--no-first-run', '--hide-scrollbars', '--force-device-scale-factor=1', 'about:blank'], { stdio: 'ignore' });

let port;
for (let i = 0; i < 100 && !port; i++) {
  await new Promise(r => setTimeout(r, 100));
  try { port = readFileSync(join(profile, 'DevToolsActivePort'), 'utf8').split('\n')[0]; } catch {}
}
if (!port) throw new Error('Chrome did not start');
const target = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json();
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
let id = 0; const wait = new Map(), events = [];
ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && wait.has(m.id)) { wait.get(m.id)(m); wait.delete(m.id); } else if (m.method) events.push(m.method); };
const send = (method, params = {}) => new Promise((r, j) => { const n = ++id; wait.set(n, m => (m.error ? j(new Error(`${method}: ${m.error.message}`)) : r(m.result))); ws.send(JSON.stringify({ id: n, method, params })); });
await send('Page.enable');

const shoot = async (url, w, h, out) => {
  await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url });
  await send('Runtime.evaluate', { awaitPromise: true, expression: `new Promise(r => { const go = () => document.fonts.ready.then(() => Promise.all([...document.images].map(i => i.complete ? 0 : new Promise(d => { i.onload = i.onerror = d; })))).then(() => setTimeout(r, 150)); document.readyState === 'complete' ? go() : addEventListener('load', go); })` });
  const { data } = await send('Page.captureScreenshot', { format: 'jpeg', quality: 86, clip: { x: 0, y: 0, width: w, height: h, scale: 1 } });
  writeFileSync(out, Buffer.from(data, 'base64'));
};

try {
  for (const s of todo) {
    await shoot(`${base}/story.html?f=${s}`, 1080, 1920, `share/${s}.jpg`);
    await shoot(`${base}/story.html?f=${s}&og`, 1200, 630, `share/${s}-og.jpg`);
    process.stdout.write('.');
  }
  console.log(`\nRendered ${todo.length} story pictures and ${todo.length} link previews into share/.`);
} finally {
  ws.close(); proc.kill(); server.close();
  setTimeout(() => { try { rmSync(profile, { recursive: true, force: true }); } catch {} }, 800);
}
