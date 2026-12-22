// Pictures placed in emails. They are stored with the ticket pictures and served
// from a public address, because readers' email programs load them without signing in.
// Pictures copied from Google Docs sit on temporary Google addresses, so they are
// copied here too, or they would vanish from the email later.
import { randomHex } from './ticketing-shared.mjs';

export const MAIL_IMAGE_PATH = '/n/i/';
const MAX_BYTES = 5 * 1024 * 1024;
const PATTERN = /^\/n\/i\/([0-9a-f]{32})\.(png|jpg|gif|webp)$/;
const TYPES = { png: 'image/png', jpg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp' };
const keyOf = id => `mail-image:${id}`;

function kindOf(buffer) {
  if (buffer.byteLength < 24) return null;
  const head = new Uint8Array(buffer, 0, 12);
  const word = String.fromCharCode(...head);
  if (word.startsWith('\x89PNG')) return 'png';
  if (head[0] === 0xff && head[1] === 0xd8) return 'jpg';
  if (word.startsWith('GIF8')) return 'gif';
  if (word.startsWith('RIFF') && word.slice(8) === 'WEBP') return 'webp';
  return null;
}

// Returns the public address, or an { error, status } to show.
export async function storeMailImage(request, env) {
  if (!env.TICKET_IMAGES) return { status: 503, error: 'Picture storage is not connected' };
  let bytes;
  if ((request.headers.get('content-type') || '').includes('application/json')) {
    const { url } = await request.json().catch(() => ({}));
    let source;
    try { source = new URL(url); } catch { return { status: 400, error: 'That picture address is not valid' }; }
    // Only Google's picture server, so this can never be used to reach other sites.
    if (source.protocol !== 'https:' || source.port || !source.hostname.endsWith('.googleusercontent.com')) return { status: 400, error: 'Add this picture with the Picture button instead' };
    const response = await fetch(source.href, { redirect: 'manual' }).catch(() => null);
    if (!response?.ok) return { status: 502, error: 'Google did not share a picture from the document' };
    if (Number(response.headers.get('content-length')) > MAX_BYTES) return { status: 413, error: 'Use pictures under 5 MB' };
    bytes = await response.arrayBuffer();
  } else bytes = await request.arrayBuffer();
  if (bytes.byteLength > MAX_BYTES) return { status: 413, error: 'Use pictures under 5 MB' };
  const kind = kindOf(bytes);
  if (!kind) return { status: 400, error: 'Use a JPG, PNG, GIF or WebP picture' };
  const id = randomHex(16);
  await env.TICKET_IMAGES.put(keyOf(id), bytes);
  return { url: `${new URL(request.url).origin}${MAIL_IMAGE_PATH}${id}.${kind}` };
}

export async function serveMailImage(env, url) {
  const match = url.pathname.match(PATTERN);
  const image = match && env.TICKET_IMAGES ? await env.TICKET_IMAGES.get(keyOf(match[1]), 'arrayBuffer') : null;
  if (!image) return new Response('Not found', { status: 404, headers: { 'cache-control': 'no-store' } });
  return new Response(image, {
    headers: { 'content-type': TYPES[match[2]], 'cache-control': 'public, max-age=31536000, immutable', 'x-content-type-options': 'nosniff', 'x-robots-tag': 'noindex' },
  });
}
