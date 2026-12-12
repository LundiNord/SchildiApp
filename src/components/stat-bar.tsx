import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Accent, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useT } from '@/i18n';

/** One labelled count with a bar showing its share of the total. */
export function StatBar({ label, count, total, detail }: { label: string; count: number; total: number; detail?: string }) {
  const t = useT();
  const theme = useTheme();
  const share = total ? count / total : 0;
  return (
    <View style={styles.row} accessible accessibilityLabel={`${label}: ${t.stats.countOf(count, total)}${detail ? `, ${detail}` : ''}`}>
      <View style={styles.text}>
        <ThemedText type="small" style={styles.label}>
          {label}
        </ThemedText>
        <ThemedText type="small">
          {count}
          {total ? ` · ${Math.round(share * 100)} %` : ''}
          {detail ? ` · ${detail}` : ''}
        </ThemedText>
      </View>
      <View style={[styles.track, { backgroundColor: theme.backgroundSelected }]}>
        <View style={[styles.fill, { width: `${Math.round(share * 100)}%`, backgroundColor: Accent }]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { gap: Spacing.one },
  text: { flexDirection: 'row', gap: Spacing.two },
  label: { flex: 1 },
  track: { height: 6, borderRadius: 3, overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3 },
});
