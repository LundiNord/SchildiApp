import AppTabs from '@/components/app-tabs';
import { TUTOR_TABS } from '@/components/tabs-config';

export default function TutorLayout() {
  return <AppTabs tabs={TUTOR_TABS} />;
}
