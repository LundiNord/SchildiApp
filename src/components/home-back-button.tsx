import { router } from 'expo-router';
import { type ColorValue, Pressable, StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { isStaff } from '@/data/types';
import { useT } from '@/i18n';
import { useOPhase } from '@/store/ophase-store';

/**
 * Back button for a screen that was opened directly, e.g. from a notification, a link or after
 * reloading the web app: there is no earlier screen to return to, so it goes to the right tab
 * (the chat list for a chat, otherwise the start page) instead.
 */
export function HomeBackButton({ route, tintColor }: { route: string; tintColor?: ColorValue }) {
  const t = useT();
  const { auth } = useOPhase();
  const view = isStaff(auth?.role) ? '/tutor' : '/ersti';
  const target = route.startsWith('chat/') ? (`${view}/chat` as const) : view;
  return (
    <Pressable
      onPress={() => router.replace(target)}
      accessibilityRole="button"
      accessibilityLabel={t.common.back}
      hitSlop={8}
      style={styles.button}>
      <ThemedText style={[styles.label, tintColor ? { color: tintColor } : null]}>‹ {t.common.back}</ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { paddingHorizontal: 8, paddingVertical: 4 },
  label: { fontSize: 17 },
});
