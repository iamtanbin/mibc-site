import type { Metadata, Viewport } from 'next';
import { OrganizerNav } from '@/components/organizer/nav';
import { CaseAdmin } from '@/components/cases/case-admin';

export const metadata: Metadata = {
  title: 'Case files',
  description: 'Organizer uploads for MIBC case files.',
  robots: { index: false, follow: false, nocache: true },
  alternates: { canonical: null },
  openGraph: null,
  twitter: null,
};

export const viewport: Viewport = { themeColor: '#1a070c', width: 'device-width', initialScale: 1, viewportFit: 'cover' };

export default function CaseManagementPage() {
  return <><OrganizerNav /><CaseAdmin /></>;
}
