import { AnnouncementList } from '@/components/announcement-list';
import { ThemedText } from '@/components/themed-text';
import { Screen } from '@/components/ui';
import { useT } from '@/i18n';

export default function ErstiNewsScreen() {
  const t = useT();
  return (
    <Screen title={t.news.title}>
      <ThemedText type="small" themeColor="textSecondary">
        {t.news.hint}
      </ThemedText>
      <AnnouncementList />
    </Screen>
  );
}
