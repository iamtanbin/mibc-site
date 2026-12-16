'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { api, type Role } from '@/components/ticketing/api';
import desk from '@/components/ticketing/ticketing.module.css';
import type { User } from './gate';
import styles from './pages.module.css';

type Account = { username: string; role: Role; name: string | null };
type Team = { accounts: Account[]; username?: string; password?: string };

export function TeamScreen({ user }: { user: User }) {
  const [team, setTeam] = useState<Team | null>(null);
  const [error, setError] = useState('');

  const run = useCallback(async (path: string, init?: { method?: string; body?: unknown }) => {
    setError('');
    try { setTeam(await api<Team>(path, init)); return true; }
    catch (problem) { setError(problem instanceof Error ? problem.message : 'Something went wrong'); return false; }
  }, []);
  useEffect(() => { if (user.role === 'super') void run('team'); }, [run, user.role]);

  if (user.role !== 'super') return <><h1>Team</h1><p className={desk.hint}>Only a super admin can manage accounts.</p></>;

  async function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    if (await run('team', { method: 'POST', body: { username: data.get('username'), name: data.get('name'), role: data.get('role') } })) form.reset();
  }

  return (
    <>
      <h1>Team</h1>
      {team?.password && (
        <div className={desk.card}>
          <h2>Password for {team.username}</h2>
          <p className={styles.password}>{team.password}</p>
          <p className={desk.hint}>Copy it now and send it to them. It is not shown again.</p>
        </div>
      )}
      {error && <p className={desk.errorText} role="alert">{error}</p>}
      <form className={desk.card} onSubmit={add}>
        <h2>Add a person</h2>
        <label><span>Name</span><input name="name" required maxLength={80} autoComplete="off" /></label>
        <label><span>Sign-in ID</span><input name="username" required minLength={3} maxLength={64} autoCapitalize="none" autoComplete="off" pattern="[a-z0-9._\-]+" /></label>
        <label><span>Role</span><select name="role" defaultValue="helper"><option value="helper">Helper</option><option value="super">Super admin</option></select></label>
        <button type="submit" className={desk.primary}>Add</button>
      </form>
      <section className={desk.card}>
        <h2>Accounts</h2>
        {team?.accounts.map(account => (
          <div key={account.username} className={styles.item}>
            <b>{account.name || account.username}</b>
            <p className={desk.hint}>{account.username} · {account.role === 'super' ? 'Super admin' : 'Helper'}{account.username === user.username ? ' · you' : ''}</p>
            {account.username !== user.username && (
              <div className={desk.row}>
                <button type="button" className={desk.linkButton} onClick={() => { if (window.confirm(`Make a new password for ${account.username}? The old one stops working.`)) void run(`team/${account.username}/reset`, { method: 'POST', body: {} }); }}>New password</button>
                <button type="button" className={desk.linkButton} onClick={() => { if (window.confirm(`Remove ${account.username}? They can no longer sign in.`)) void run(`team/${account.username}`, { method: 'DELETE' }); }}>Remove</button>
              </div>
            )}
          </div>
        ))}
      </section>
    </>
  );
}
