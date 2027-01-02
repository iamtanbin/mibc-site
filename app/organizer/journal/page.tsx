'use client';

import { Gate } from '@/components/organizer/gate';
import { JournalScreen } from '@/components/organizer/journal';

export default function Page() {
  return <Gate>{() => <JournalScreen />}</Gate>;
}
