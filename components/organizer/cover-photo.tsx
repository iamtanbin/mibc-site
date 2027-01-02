'use client';

import { useEffect, useRef, useState, type PointerEvent } from 'react';
import desk from '@/components/ticketing/ticketing.module.css';
import { upload } from './rich-editor';
import styles from './journal.module.css';

// Every cover photo is saved in one shape and size, so every page can rely on it.
const WIDTH = 1600;
const HEIGHT = 900;
const SHARP = 1000; // Fewer real pixels across than this looks blurry at full size.
const EMPTY_SPACE = '#2a0c16';

type Props = { src: string; alt: string; disabled: boolean; onChange: (src: string) => void };
type Place = { scale: number; x: number; y: number }; // x and y: how far the photo's middle is from the frame's.

export function CoverPhoto({ src, alt, disabled, onChange }: Props) {
  const picker = useRef<HTMLInputElement>(null);
  const [source, setSource] = useState('');
  const close = () => { if (source.startsWith('blob:')) URL.revokeObjectURL(source); setSource(''); };
  return (
    <div className={styles.cover}>
      <span>Cover photo</span>
      {src ? <img src={src} alt={alt} /> : <div className={styles.noCover}>No photo yet</div>}
      <small>Best size: {WIDTH} × {HEIGHT} pixels, wide. You choose what shows after picking a photo.</small>
      <div className={styles.coverTools}>
        <button type="button" className={desk.secondary} disabled={disabled} onClick={() => picker.current?.click()}>{src ? 'Change photo' : 'Add photo'}</button>
        {src && <button type="button" className={desk.secondary} disabled={disabled} onClick={() => setSource(src)}>Adjust</button>}
      </div>
      <input ref={picker} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={event => { const file = event.target.files?.[0]; if (file) setSource(URL.createObjectURL(file)); event.target.value = ''; }} />
      {source && <Frame source={source} onClose={close} onDone={url => { onChange(url); close(); }} />}
    </div>
  );
}

function Frame({ source, onClose, onDone }: { source: string; onClose: () => void; onDone: (url: string) => void }) {
  const box = useRef<HTMLDialogElement>(null);
  const photo = useRef<HTMLImageElement>(null);
  const grip = useRef<{ x: number; y: number; from: Place } | null>(null);
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const [place, setPlace] = useState<Place>({ scale: 1, x: 0, y: 0 });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => { box.current?.showModal(); }, []);

  const fill = size ? Math.max(WIDTH / size.width, HEIGHT / size.height) : 1;
  const whole = size ? Math.min(WIDTH / size.width, HEIGHT / size.height) : 1;

  // Keeps the photo from leaving the frame.
  const settle = (next: Place, of = size) => {
    if (!of) return;
    const limit = (value: number, length: number, room: number) => { const most = Math.abs(length * next.scale - room) / 2; return Math.min(most, Math.max(-most, value)); };
    setPlace({ scale: next.scale, x: limit(next.x, of.width, WIDTH), y: limit(next.y, of.height, HEIGHT) });
  };
  const resize = (scale: number) => settle({ scale, x: place.x * scale / place.scale, y: place.y * scale / place.scale });

  const loaded = () => {
    const { naturalWidth: width, naturalHeight: height } = photo.current!;
    const scale = Math.max(WIDTH / width, HEIGHT / height);
    setSize({ width, height });
    // Faces are usually in the upper part of a tall photo.
    settle({ scale, x: 0, y: (height * scale - HEIGHT) / 4 }, { width, height });
  };

  const drag = (event: PointerEvent<HTMLDivElement>) => {
    if (!grip.current) return;
    const ratio = WIDTH / event.currentTarget.clientWidth;
    const { x, y, from } = grip.current;
    settle({ scale: from.scale, x: from.x + (event.clientX - x) * ratio, y: from.y + (event.clientY - y) * ratio });
  };

  async function save() {
    if (!size || !photo.current) return;
    setBusy(true);
    setError('');
    try {
      const canvas = document.createElement('canvas');
      canvas.width = WIDTH;
      canvas.height = HEIGHT;
      const paint = canvas.getContext('2d')!;
      paint.fillStyle = EMPTY_SPACE;
      paint.fillRect(0, 0, WIDTH, HEIGHT);
      paint.imageSmoothingQuality = 'high';
      const width = size.width * place.scale;
      const height = size.height * place.scale;
      paint.drawImage(photo.current, (WIDTH - width) / 2 + place.x, (HEIGHT - height) / 2 + place.y, width, height);
      const blob = await new Promise<Blob | null>(resolve => { canvas.toBlob(resolve, 'image/jpeg', 0.86); });
      if (!blob) throw new Error('The photo could not be read');
      onDone(new URL(await upload(blob, true)).pathname);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'The photo could not be added');
      setBusy(false);
    }
  }

  const isWhole = Math.abs(place.scale - whole) < 0.001;
  const move = (x: number, y: number) => settle({ ...place, x: place.x + x, y: place.y + y });
  const keys: Record<string, [number, number]> = { ArrowLeft: [-20, 0], ArrowRight: [20, 0], ArrowUp: [0, -20], ArrowDown: [0, 20] };

  return (
    <dialog ref={box} className={styles.cropper} aria-label="Place the cover photo" onClose={onClose}>
      <h2>Place the photo</h2>
      <p className={desk.hint}>Drag the photo so the important part is inside the frame. This is how it will look everywhere.</p>
      <div
        className={styles.frame}
        tabIndex={0}
        role="group"
        aria-label="Photo position. Use the arrow keys to move it."
        onPointerDown={event => { event.currentTarget.setPointerCapture(event.pointerId); grip.current = { x: event.clientX, y: event.clientY, from: place }; }}
        onPointerMove={drag}
        onPointerUp={() => { grip.current = null; }}
        onPointerCancel={() => { grip.current = null; }}
        onKeyDown={event => { const step = keys[event.key]; if (step) { event.preventDefault(); move(...step); } }}
      >
        <img
          ref={photo}
          src={source}
          alt=""
          draggable={false}
          onLoad={loaded}
          onError={() => setError('This photo could not be opened. Use a JPG, PNG or WebP photo.')}
          style={size ? { width: `${size.width * place.scale / WIDTH * 100}%`, left: `${50 + place.x / WIDTH * 100}%`, top: `${50 + place.y / HEIGHT * 100}%` } : { opacity: 0 }}
        />
      </div>
      {size && (
        <div className={styles.zoom}>
          <label><span>Zoom</span><input type="range" min={whole} max={fill * 3} step="any" value={place.scale} onChange={event => resize(Number(event.target.value))} /></label>
          {whole < fill * 0.99 && <button type="button" className={desk.secondary} onClick={() => resize(isWhole ? fill : whole)}>{isWhole ? 'Fill the frame' : 'Show whole photo'}</button>}
        </div>
      )}
      {size && WIDTH / place.scale < SHARP && size.width * place.scale >= WIDTH - 1 && <p className={styles.warn}>This may look blurry. Zoom out, or use a photo at least {WIDTH} pixels wide.</p>}
      {error && <p className={desk.errorText} role="alert">{error}</p>}
      <div className={styles.cropActions}>
        <button type="button" className={desk.secondary} disabled={busy} onClick={() => box.current?.close()}>Cancel</button>
        <button type="button" className={desk.primary} disabled={busy || !size} onClick={() => void save()}>{busy ? 'Saving the photo…' : 'Use this photo'}</button>
      </div>
    </dialog>
  );
}
