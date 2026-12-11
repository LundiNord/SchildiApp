import AppTabs from '@/components/app-tabs';
import { ERSTI_TABS } from '@/components/tabs-config';

export default function ErstiLayout() {
  return <AppTabs tabs={ERSTI_TABS} />;
}
