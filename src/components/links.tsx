import { Linking, Pressable } from 'react-native';

import { ThemedText } from '@/components/themed-text';

export function LinkText({ url, label }: { url: string; label: string }) {
  return (
    <Pressable onPress={() => Linking.openURL(url)} accessibilityRole="link" hitSlop={6}>
      <ThemedText type="linkPrimary">{label}</ThemedText>
    </Pressable>
  );
}
