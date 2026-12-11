import { Redirect } from 'expo-router';

import AppTabs from '@/components/app-tabs';
import { ERSTI_TABS } from '@/components/tabs-config';
import { isStaff } from '@/data/types';
import { useOPhase } from '@/store/ophase-store';

export default function ErstiLayout() {
  const { auth, ready } = useOPhase();
  if (!ready) return null;
  // Tutor and admin accounts always get the tutor view
  if (isStaff(auth?.role)) return <Redirect href="/tutor" />;
  return <AppTabs tabs={ERSTI_TABS} />;
}
