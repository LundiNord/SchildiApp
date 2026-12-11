import { Redirect } from 'expo-router';

import { useOPhase } from '@/store/ophase-store';

/** Sends people to the part of the app they picked last time. */
export default function Index() {
  const { state, ready } = useOPhase();
  if (!ready) return null;
  if (state.role === 'tutor') return <Redirect href="/tutor" />;
  if (state.role === 'ersti') return <Redirect href="/ersti" />;
  return <Redirect href="/welcome" />;
}
