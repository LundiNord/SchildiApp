import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import { useColorScheme } from 'react-native';

import { OPhaseProvider } from '@/store/ophase-store';

export default function RootLayout() {
  const colorScheme = useColorScheme();
  return (
    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      <OPhaseProvider>
        <Stack screenOptions={{ headerBackTitle: 'Zurück' }}>
          <Stack.Screen name="index" options={{ headerShown: false }} />
          <Stack.Screen name="welcome" options={{ headerShown: false, title: 'Willkommen' }} />
          <Stack.Screen name="tutor" options={{ headerShown: false, title: 'Tutor:innen' }} />
          <Stack.Screen name="ersti" options={{ headerShown: false, title: 'O-Phase' }} />
          <Stack.Screen name="event/[id]" options={{ title: 'Programmpunkt' }} />
          <Stack.Screen name="offer/[id]" options={{ title: 'Tickets' }} />
          <Stack.Screen name="login" options={{ title: 'Anmelden', presentation: 'modal' }} />
          <Stack.Screen name="privacy" options={{ title: 'Datenschutz' }} />
          <Stack.Screen name="scan" options={{ title: 'QR-Code scannen', presentation: 'modal' }} />
        </Stack>
      </OPhaseProvider>
    </ThemeProvider>
  );
}
