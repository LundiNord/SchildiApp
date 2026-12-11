import { Modal, Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useT } from '@/i18n';

/**
 * "Are you sure?" dialog for things that can't be undone. Built on Modal because React Native's
 * Alert does nothing on the web. Tapping outside or the back button cancels.
 */
export function ConfirmDialog({
  visible,
  title,
  message,
  confirmLabel,
  busy,
  onConfirm,
  onCancel,
}: {
  visible: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const theme = useTheme();
  const t = useT();
  const cancel = () => {
    if (!busy) onCancel();
  };
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={cancel}>
      <Pressable style={styles.backdrop} onPress={cancel} accessibilityLabel={t.common.cancel}>
        {/* Taps on the dialog itself don't reach the backdrop */}
        <Pressable
          style={[styles.dialog, { backgroundColor: theme.background }]}
          onPress={() => {}}
          accessibilityRole="alert"
          accessibilityViewIsModal>
          <ThemedText type="smallBold">{title}</ThemedText>
          <ThemedText type="small">{message}</ThemedText>
          <View style={styles.buttons}>
            <Button label={t.common.cancel} variant="secondary" onPress={cancel} disabled={busy} />
            <Button label={busy ? t.common.pleaseWait : confirmLabel} variant="danger" onPress={onConfirm} disabled={busy} />
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.four,
  },
  dialog: { width: '100%', maxWidth: 420, borderRadius: Spacing.three, padding: Spacing.four, gap: Spacing.three },
  buttons: { flexDirection: 'row', justifyContent: 'flex-end', flexWrap: 'wrap', gap: Spacing.two },
});
