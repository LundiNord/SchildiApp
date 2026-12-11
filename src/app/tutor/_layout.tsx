import { Redirect } from 'expo-router';

import AppTabs from '@/components/app-tabs';
import { TUTOR_TABS } from '@/components/tabs-config';
import { isStaff } from '@/data/types';
import { useOPhase } from '@/store/ophase-store';

export default function TutorLayout() {
  const { auth, ready } = useOPhase();
  if (!ready) return null;
  // Only tutor and admin accounts (set by their sign-up code) get the tutor view
  if (!isStaff(auth?.role)) return <Redirect href="/ersti" />;
  return <AppTabs tabs={TUTOR_TABS} />;
}
