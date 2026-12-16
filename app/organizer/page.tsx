import type { Metadata, Viewport } from 'next';
import { OrganizerNav } from '@/components/organizer/nav';
import { ORGANIZER_MENU } from '@/components/organizer/menu';
import styles from './organizer.module.css';

export const metadata: Metadata = {
  title: 'Organizer',
  description: 'All MIBC organizer tools in one place.',
  robots: { index: false, follow: false, nocache: true },
  alternates: { canonical: null },
  openGraph: null,
  twitter: null,
};

export const viewport: Viewport = { themeColor: '#1a070c', width: 'device-width', initialScale: 1, viewportFit: 'cover' };

export default function OrganizerPage() {
  return (
    <>
      <OrganizerNav />
      <main className={styles.home}>
        <h1>Organizer tools</h1>
        <p>Pick what you want to do. Each tool still asks you to sign in for now.</p>
        <ul>
          {ORGANIZER_MENU.slice(1).map(item => (
            <li key={item.href}>
              <a href={item.href}><strong>{item.label}</strong><span>{item.about}</span></a>
            </li>
          ))}
        </ul>
      </main>
    </>
  );
}
