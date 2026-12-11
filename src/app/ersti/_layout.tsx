import { Redirect } from 'expo-router';

import AppTabs from '@/components/app-tabs';
import { ERSTI_TABS } from '@/components/tabs-config';
import { isStaff } from '@/data/types';
import { needsPreferences, useOPhase } from '@/store/ophase-store';

export default function ErstiLayout() {
  const { auth, ready, state } = useOPhase();
  if (!ready) return null;
  // Tutor and admin accounts always get the tutor view
  if (isStaff(auth?.role)) return <Redirect href="/tutor" />;
  // New Erstis answer a few planning questions first, once
  if (needsPreferences(state, auth)) return <Redirect href="/preferences" />;
  return <AppTabs tabs={ERSTI_TABS} />;
}
