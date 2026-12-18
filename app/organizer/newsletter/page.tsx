'use client';

import { Gate } from '@/components/organizer/gate';
import { NewsletterScreen } from '@/components/organizer/newsletter';

export default function Page() {
  return <Gate>{() => <NewsletterScreen />}</Gate>;
}
