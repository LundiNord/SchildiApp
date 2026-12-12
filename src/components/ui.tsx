import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, type TextInputProps, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Accent, BottomTabInset, TopTabInset, MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { localeTag, useI18n, useT } from '@/i18n';
import { useOPhase } from '@/store/ophase-store';

/**
 * Scrollable page. Tab screens show a big title and leave room for the web tab bar;
 * stacked screens (inTabs=false) already have a native header with the title.
 * Standalone screens (no tabs, header hidden) show their own title below the status bar.
 */
export function Screen({
  title,
  children,
  inTabs = true,
  standalone = false,
}: {
  title: string;
  children: ReactNode;
  inTabs?: boolean;
  standalone?: boolean;
}) {
  const ownTitle = inTabs || standalone;
  return (
    <ThemedView style={styles.screen}>
      <SafeAreaView style={styles.safe} edges={ownTitle ? ['top', 'left', 'right'] : ['left', 'right']}>
        <ScrollView
          contentContainerStyle={[styles.scroll, inTabs && !standalone && styles.scrollInTabs]}
          keyboardShouldPersistTaps="handled">
          {ownTitle && <ThemedText type="subtitle">{title}</ThemedText>}
          <OfflineBanner />
          <ErrorBanner />
          {children}
        </ScrollView>
      </SafeAreaView>
    </ThemedView>
  );
}

/** Without a connection the app shows its cached copy; says how old it is and retries on tap. */
function OfflineBanner() {
  const { offline, retry } = useOPhase();
  const { lang, t } = useI18n();
  const theme = useTheme();
  if (!offline) return null;
  const since = offline.cachedAt
    ? new Date(offline.cachedAt).toLocaleString(localeTag(lang), { weekday: 'short', hour: '2-digit', minute: '2-digit' })
    : undefined;
  return (
    <Pressable
      onPress={retry}
      accessibilityRole="button"
      style={[styles.offline, { backgroundColor: theme.backgroundSelected }]}>
      <ThemedText type="small">{t.errors.offlineBanner(since)}</ThemedText>
    </Pressable>
  );
}

function ErrorBanner() {
  const { error, clearError } = useOPhase();
  const t = useT();
  if (!error) return null;
  return (
    <Pressable onPress={clearError} accessibilityRole="alert" style={styles.error}>
      <ThemedText type="small" style={styles.onAccent}>
        {error} {t.common.tapToClose}
      </ThemedText>
    </Pressable>
  );
}

export function Card({ children, onPress }: { children: ReactNode; onPress?: () => void }) {
  const body = (
    <ThemedView type="backgroundElement" style={styles.card}>
      {children}
    </ThemedView>
  );
  if (!onPress) return body;
  return (
    <Pressable onPress={onPress} style={({ pressed }) => pressed && styles.pressed}>
      {body}
    </Pressable>
  );
}

export function Chip({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected?: boolean;
  onPress?: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      style={({ pressed }) => [
        styles.chip,
        { backgroundColor: selected ? Accent : theme.backgroundSelected },
        pressed && styles.pressed,
      ]}>
      <ThemedText type="small" style={selected ? styles.onAccent : undefined}>
        {label}
      </ThemedText>
    </Pressable>
  );
}

export function Button({
  label,
  onPress,
  variant = 'primary',
  disabled,
}: {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'danger';
  disabled?: boolean;
}) {
  const theme = useTheme();
  const bg = variant === 'primary' ? Accent : variant === 'danger' ? '#D93F3F' : theme.backgroundSelected;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: bg },
        (pressed || disabled) && styles.pressed,
      ]}>
      <ThemedText type="smallBold" style={variant === 'secondary' ? undefined : styles.onAccent}>
        {label}
      </ThemedText>
    </Pressable>
  );
}

export function Field(props: TextInputProps) {
  const theme = useTheme();
  return (
    <TextInput
      placeholderTextColor={theme.textSecondary}
      {...props}
      // On the web a multiline field is a <textarea>, two lines tall without padding unless told otherwise
      numberOfLines={props.multiline ? (props.numberOfLines ?? 4) : props.numberOfLines}
      style={[
        styles.field,
        props.multiline && styles.multiline,
        { color: theme.text, backgroundColor: theme.backgroundSelected },
        props.style,
      ]}
    />
  );
}

export function Row({ children }: { children: ReactNode }) {
  return <View style={styles.row}>{children}</View>;
}

export function Checkbox({ checked, onPress }: { checked: boolean; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      hitSlop={8}
      style={[
        styles.checkbox,
        { borderColor: checked ? Accent : theme.textSecondary, backgroundColor: checked ? Accent : 'transparent' },
      ]}>
      {checked && <ThemedText style={styles.onAccent}>✓</ThemedText>}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  offline: { borderRadius: Spacing.two, padding: Spacing.three },
  screen: { flex: 1, flexDirection: 'row', justifyContent: 'center' },
  safe: { flex: 1, maxWidth: MaxContentWidth },
  scroll: {
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.four,
    paddingBottom: Spacing.six,
    gap: Spacing.three,
  },
  scrollInTabs: {
    paddingTop: TopTabInset + Spacing.four,
    paddingBottom: BottomTabInset + Spacing.six,
  },
  card: { borderRadius: Spacing.three, padding: Spacing.three, gap: Spacing.two },
  pressed: { opacity: 0.6 },
  error: { backgroundColor: '#D93F3F', borderRadius: Spacing.two, padding: Spacing.three },
  chip: { paddingVertical: Spacing.one, paddingHorizontal: Spacing.three, borderRadius: 999 },
  onAccent: { color: '#ffffff' },
  button: {
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.three,
    borderRadius: Spacing.two,
    alignItems: 'center',
  },
  field: {
    flex: 1,
    minHeight: 40,
    paddingHorizontal: Spacing.three,
    borderRadius: Spacing.two,
    fontSize: 16,
  },
  multiline: {
    minHeight: 104,
    maxHeight: 200,
    paddingVertical: Spacing.two,
    lineHeight: 22,
    textAlignVertical: 'top',
  },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two, alignItems: 'center' },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 6,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
