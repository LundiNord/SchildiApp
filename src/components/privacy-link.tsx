import { router } from 'expo-router';
import { Pressable } from 'react-native';

import { ThemedText } from '@/components/themed-text';

export function PrivacyLink({ label = 'Datenschutzerklärung' }: { label?: string }) {
  return (
    <Pressable onPress={() => router.push('/privacy')} accessibilityRole="link" hitSlop={6}>
      <ThemedText type="linkPrimary">{label}</ThemedText>
    </Pressable>
  );
}
