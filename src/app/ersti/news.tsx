import { AnnouncementList } from '@/components/announcement-list';
import { ThemedText } from '@/components/themed-text';
import { Screen } from '@/components/ui';

export default function ErstiNewsScreen() {
  return (
    <Screen title="Neuigkeiten">
      <ThemedText type="small" themeColor="textSecondary">
        Planänderungen kündigen die Tutor:innen hier und im Discord an.
      </ThemedText>
      <AnnouncementList />
    </Screen>
  );
}
