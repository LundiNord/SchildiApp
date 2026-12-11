import { router } from 'expo-router';
import { Pressable } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { useT } from '@/i18n';

export function PrivacyLink({ label }: { label?: string }) {
  const t = useT();
  return (
    <Pressable onPress={() => router.push('/privacy')} accessibilityRole="link" hitSlop={6}>
      <ThemedText type="linkPrimary">{label ?? t.common.privacyPolicy}</ThemedText>
    </Pressable>
  );
}
