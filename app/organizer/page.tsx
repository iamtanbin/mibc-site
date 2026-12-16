'use client';

import { Gate } from '@/components/organizer/gate';
import { HomeScreen } from '@/components/organizer/home';

export default function Page() {
  return <Gate>{user => <HomeScreen user={user} />}</Gate>;
}
