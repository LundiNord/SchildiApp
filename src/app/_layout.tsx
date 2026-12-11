import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import { useColorScheme } from 'react-native';

import { OPhaseProvider } from '@/store/ophase-store';

export default function RootLayout() {
  const colorScheme = useColorScheme();
  return (
    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      <OPhaseProvider>
        <Stack>
          <Stack.Screen name="(tabs)" options={{ headerShown: false, title: 'O-Phase' }} />
          <Stack.Screen name="event/[id]" options={{ title: 'Programmpunkt', headerBackTitle: 'Zurück' }} />
        </Stack>
      </OPhaseProvider>
    </ThemeProvider>
  );
}
