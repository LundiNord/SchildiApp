import { router } from 'expo-router';
import { StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { PrivacyLink } from '@/components/privacy-link';
import { Card, Screen } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import type { Role } from '@/data/types';
import { useOPhase } from '@/store/ophase-store';

export default function WelcomeScreen() {
  const { dispatch } = useOPhase();

  const choose = (role: Role) => {
    dispatch({ type: 'setRole', role });
    router.replace(role === 'tutor' ? '/tutor' : '/ersti');
  };

  return (
    <Screen title="Willkommen 🐢" inTabs={false}>
      <ThemedText>Die App zur O-Phase von Studier Langsam. Wer bist du?</ThemedText>

      <Card onPress={() => choose('ersti')}>
        <ThemedText type="smallBold" style={styles.big}>
          Ich bin Ersti
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          Wochenplan, Neuigkeiten, FAQ und wo du Hilfe findest.
        </ThemedText>
      </Card>

      <Card onPress={() => choose('tutor')}>
        <ThemedText type="smallBold" style={styles.big}>
          Ich bin Tutor:in
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          Programm planen, Leitung verteilen, Aufgaben und Ankündigungen.
        </ThemedText>
      </Card>

      <ThemedText type="small" themeColor="textSecondary">
        Du kannst das später jederzeit wechseln.
      </ThemedText>
      <PrivacyLink />
    </Screen>
  );
}

const styles = StyleSheet.create({
  big: { fontSize: 20, lineHeight: 28, marginBottom: Spacing.one },
});
