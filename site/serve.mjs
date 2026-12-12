// Tiny static server for previewing the landing concepts: node serve.mjs [port]
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('.', import.meta.url));
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
const port = +process.argv[2] || 8810;

createServer(async (req, res) => {
  // POST /save?name=x stores a rendered PNG in elements/ (used by elements.html to export its renders).
  if (req.method === 'POST' && req.url.startsWith('/save')) {
    const name = (new URL(req.url, 'http://x').searchParams.get('name') || '').replace(/[^a-z0-9-]/gi, '');
    if (!name) { res.writeHead(400).end(); return; }
    const chunks = []; for await (const c of req) chunks.push(c);
    const { mkdir, writeFile } = await import('node:fs/promises');
    await mkdir(join(root, 'elements'), { recursive: true });
    await writeFile(join(root, 'elements', name + '.png'), Buffer.concat(chunks));
    res.writeHead(200).end('saved'); return;
  }
  let path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (path.endsWith('/')) path += 'index.html';
  const file = normalize(join(root, path));
  if (!file.startsWith(root)) { res.writeHead(403).end(); return; }
  try {
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': types[extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' }).end(body);
  } catch { res.writeHead(404).end('Not found'); }
}).listen(port, process.env.HOST || '127.0.0.1', () => console.log(`Website pages at http://localhost:${port}/10-home.html`));
