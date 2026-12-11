import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import { StyleSheet, useColorScheme } from 'react-native';

import { PB_URL } from '@/backend/pb';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { OPhaseProvider } from '@/store/ophase-store';

export default function RootLayout() {
  const colorScheme = useColorScheme();
  return (
    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      {PB_URL ? <App /> : <MissingServer />}
    </ThemeProvider>
  );
}

function App() {
  return (
    <OPhaseProvider>
      <Stack screenOptions={{ headerBackTitle: 'Zurück' }}>
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen name="tutor" options={{ headerShown: false, title: 'Tutor:innen' }} />
        <Stack.Screen name="ersti" options={{ headerShown: false, title: 'O-Phase' }} />
        <Stack.Screen name="event/[id]" options={{ title: 'Programmpunkt' }} />
        <Stack.Screen name="offer/[id]" options={{ title: 'Tickets' }} />
        <Stack.Screen name="login" options={{ title: 'Anmelden', presentation: 'modal' }} />
        <Stack.Screen name="privacy" options={{ title: 'Datenschutz' }} />
        <Stack.Screen name="scan" options={{ title: 'QR-Code scannen', presentation: 'modal' }} />
        <Stack.Screen name="chat/[id]" options={{ title: 'Chat' }} />
        <Stack.Screen name="chat/new" options={{ title: 'Direktnachricht' }} />
        <Stack.Screen name="chat/group" options={{ title: 'Gruppe' }} />
        <Stack.Screen name="chat/poll" options={{ title: 'Neue Umfrage' }} />
        <Stack.Screen name="preferences" options={{ title: 'Deine Angaben' }} />
        <Stack.Screen name="admin/users" options={{ title: 'Konten & Statistik' }} />
      </Stack>
    </OPhaseProvider>
  );
}

/** Build without EXPO_PUBLIC_PB_URL: the app needs its server, so say how to set it. */
function MissingServer() {
  return (
    <ThemedView style={styles.missing}>
      <ThemedText type="subtitle">Kein Server eingestellt</ThemedText>
      <ThemedText>
        Diese Version der App wurde ohne Server-Adresse gebaut. Setze beim Bauen EXPO_PUBLIC_PB_URL, z. B.
        EXPO_PUBLIC_PB_URL=https://api.example.org npx expo start
      </ThemedText>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  missing: { flex: 1, justifyContent: 'center', padding: Spacing.four, gap: Spacing.three },
});
