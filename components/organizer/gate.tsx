'use client';

import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { api, ApiError, type Role } from '@/components/ticketing/api';
import desk from '@/components/ticketing/ticketing.module.css';
import { OrganizerNav } from './nav';
import styles from './pages.module.css';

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

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setError('');
    try {
      await api('login', { method: 'POST', body: { username: form.get('username'), password: form.get('password') } });
      await load();
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Could not sign in');
    }
  }

  return (
    <>
      <OrganizerNav />
      <main className={`${styles.page} ${desk.embed}`}>
        {loading ? <p className={desk.hint}>Loading…</p> : user ? children(user) : (
          <form className={`${desk.card} ${styles.login}`} onSubmit={signIn}>
            <h1>Organizer sign in</h1>
            <label><span>Organizer ID</span><input name="username" autoComplete="username" autoCapitalize="none" spellCheck={false} required /></label>
            <label><span>Password</span><input name="password" type="password" autoComplete="current-password" required /></label>
            {error && <p className={desk.errorText} role="alert">{error}</p>}
            <button type="submit" className={desk.primary}>Sign in</button>
          </form>
        )}
        {user && error && <p className={desk.errorText} role="alert">{error}</p>}
      </main>
    </>
  );
}
