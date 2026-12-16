'use client';

import { EmailsScreen } from '@/components/organizer/emails';
import { Gate } from '@/components/organizer/gate';

export default function Page() {
  return <Gate>{() => <EmailsScreen />}</Gate>;
}
