'use client';

import { useState, type FormEvent } from 'react';
import { api } from '@/components/ticketing/api';
import desk from '@/components/ticketing/ticketing.module.css';

// The one sign in screen for every organizer tool.
export function SignIn({ onDone }: { onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError('');
    try {
      await api('login', { method: 'POST', body: { username: form.get('username'), password: form.get('password') } });
      onDone();
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Could not sign in');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={`${desk.app} ${desk.loginScreen}`}>
      <form className={desk.loginCard} onSubmit={submit}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/images/mibc-logo.webp" alt="MIBC" width={96} height={69} className={desk.loginLogo} />
        <h1>Organizer sign in</h1>
        <label><span>Organizer ID</span><input name="username" autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} required /></label>
        <label><span>Password</span><input name="password" type="password" autoComplete="current-password" required /></label>
        {error && <p className={desk.errorText} role="alert">{error}</p>}
        <button type="submit" className={desk.primary} disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
      </form>
    </div>
  );
}
