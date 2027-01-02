'use client';

import { useEffect, useState } from 'react';
import { ORGANIZER_MENU } from './menu';
import styles from './nav.module.css';

// Which menu entry matches the address. Each tool opens on its first screen
// when the address has no "#part".
function current(path: string, hash: string) {
  if (path.startsWith('/organizer/emails')) return '/organizer/emails/';
  if (path.startsWith('/organizer/team')) return '/organizer/team/';
  if (path.startsWith('/organizer/newsletter')) return '/organizer/newsletter/';
  if (path.startsWith('/organizer/journal')) return '/organizer/journal/';
  if (path.startsWith('/organizer/messages')) return '/organizer/messages/';
  if (path.startsWith('/organizer')) return '/organizer/';
  if (path.startsWith('/casemanagement')) return '/casemanagement/';
  const part = hash.slice(1).split('/')[0];
  return `/ticketmanagement/#${part || 'scan'}`;
}

export function OrganizerNav() {
  const [active, setActive] = useState('');
  const [helper, setHelper] = useState(false);

  // Helpers do not see the screens they cannot use. The server enforces it too.
  useEffect(() => {
    const check = () => {
      fetch('/api/tm/session', { credentials: 'same-origin', cache: 'no-store' })
        .then(response => (response.ok ? response.json() : null))
        .then(user => setHelper(user?.role === 'helper'))
        .catch(() => undefined);
    };
    check();
    window.addEventListener('mibc-account', check);
    return () => window.removeEventListener('mibc-account', check);
  }, []);

  useEffect(() => {
    const update = () => {
      const next = current(window.location.pathname, window.location.hash);
      setActive(next);
      // On a phone the menu scrolls sideways, so keep the open tool in view.
      requestAnimationFrame(() => document.querySelector(`.${styles.bar} [aria-current]`)?.scrollIntoView({ block: 'nearest', inline: 'center' }));
    };
    update();
    window.addEventListener('hashchange', update);
    return () => window.removeEventListener('hashchange', update);
  }, []);

  return (
    <nav className={styles.bar} aria-label="Organizer tools">
      <span className={styles.brand}>MIBC organizer</span>
      {ORGANIZER_MENU.filter(item => !(helper && item.superOnly)).map(item => (
        <a key={item.href} href={item.href} aria-current={active === item.href ? 'page' : undefined}>{item.label}</a>
      ))}
    </nav>
  );
}
