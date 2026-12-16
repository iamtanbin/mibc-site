'use client';

import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { api, ApiError, type Role } from '@/components/ticketing/api';
import desk from '@/components/ticketing/ticketing.module.css';
import { OrganizerNav } from './nav';
import styles from './pages.module.css';
import { SignIn } from './sign-in';

export type User = { username: string; name: string; role: Role };

// The frame for the organizer pages: the menu, then a sign in or the page.
export function Gate({ children }: { children: (user: User) => ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      setUser(await api<User>('session'));
      window.dispatchEvent(new Event('mibc-account'));
    } catch (problem) {
      if (!(problem instanceof ApiError && problem.status === 401)) setError(problem instanceof Error ? problem.message : 'Could not load');
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { void load(); }, [load]);

  return (
    <>
      <OrganizerNav />
      <main className={`${styles.page} ${desk.embed}`}>
        {loading ? <p className={desk.hint}>Loading…</p> : user ? children(user) : <SignIn onDone={() => void load()} />}
        {user && error && <p className={desk.errorText} role="alert">{error}</p>}
      </main>
    </>
  );
}
