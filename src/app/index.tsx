import { Redirect } from 'expo-router';

import { isStaff } from '@/data/types';
import { useOPhase } from '@/store/ophase-store';

/** The account decides the view (its sign-up code set the role); logged out means the Ersti view. */
export default function Index() {
  const { auth, ready } = useOPhase();
  if (!ready) return null;
  return <Redirect href={isStaff(auth?.role) ? '/tutor' : '/ersti'} />;
}
