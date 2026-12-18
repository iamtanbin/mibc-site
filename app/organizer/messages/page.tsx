'use client';

import { Gate } from '@/components/organizer/gate';
import { MessagesScreen } from '@/components/organizer/messages';

export default function Page() {
  return <Gate>{() => <MessagesScreen />}</Gate>;
}
