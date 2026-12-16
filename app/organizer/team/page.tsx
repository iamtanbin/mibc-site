'use client';

import { Gate } from '@/components/organizer/gate';
import { TeamScreen } from '@/components/organizer/team';

export default function Page() {
  return <Gate>{user => <TeamScreen user={user} />}</Gate>;
}
