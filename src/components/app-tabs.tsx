import { NativeTabs } from 'expo-router/native-tabs';
import { useColorScheme } from 'react-native';

import type { TabDef } from '@/components/tabs-config';
import { Colors } from '@/constants/theme';
import { useT } from '@/i18n';
import { useUnreadCounts } from '@/store/ophase-store';

export default function AppTabs({ tabs }: { tabs: TabDef[] }) {
  const scheme = useColorScheme();
  const colors = Colors[scheme === 'dark' ? 'dark' : 'light'];
  const { total } = useUnreadCounts();
  const t = useT();

  return (
    <NativeTabs
      backgroundColor={colors.background}
      indicatorColor={colors.backgroundElement}
      labelStyle={{ selected: { color: colors.text } }}
      labelVisibilityMode="labeled">
      {tabs.map((tab) => (
        <NativeTabs.Trigger key={tab.name} name={tab.name}>
          <NativeTabs.Trigger.Label>{t.tabs[tab.label]}</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon sf={tab.sf} md={tab.md} />
          {/* Unread messages on this device */}
          <NativeTabs.Trigger.Badge hidden={tab.name !== 'chat' || total === 0}>
            {total > 99 ? '99+' : String(total)}
          </NativeTabs.Trigger.Badge>
        </NativeTabs.Trigger>
      ))}
    </NativeTabs>
  );
}
