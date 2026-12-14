import { DarkTheme, DefaultTheme, type Href, router, Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { StyleSheet, useColorScheme } from 'react-native';

import { useUmamiScreenViews } from '@/analytics/umami';
import { PB_URL } from '@/backend/pb';
import { HomeBackButton } from '@/components/home-back-button';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { I18nProvider, useT } from '@/i18n';
import { openTappedNotifications } from '@/push/push';
import { OPhaseProvider } from '@/store/ophase-store';

export default function RootLayout() {
  const colorScheme = useColorScheme();
  return (
    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      {/* Dark status bar icons on the light theme, light ones on the dark theme */}
      <StatusBar style={colorScheme === 'dark' ? 'light' : 'dark'} />
      <I18nProvider>{PB_URL ? <App /> : <MissingServer />}</I18nProvider>
    </ThemeProvider>
  );
}

function App() {
  const t = useT();
  const titles = t.screens;
  // Android app: a tapped chat notification opens that chat
  useEffect(() => openTappedNotifications((path) => router.push(path as Href)), []);
  // Android/iOS: anonymous screen views to our own Umami server, if configured (web: script tag)
  useUmamiScreenViews();
  return (
    <OPhaseProvider>
      <Stack
        screenOptions={({ navigation, route }) => {
          const options = { headerBackTitle: t.common.back };
          if (navigation.canGoBack()) return options;
          // Opened directly (notification, link, reload): no screen below, so offer a way back anyway
          return {
            ...options,
            headerLeft: (props) => <HomeBackButton route={route.name} tintColor={props.tintColor} />,
          };
        }}>
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen name="tutor" options={{ headerShown: false, title: titles.tutor }} />
        <Stack.Screen name="ersti" options={{ headerShown: false, title: titles.ersti }} />
        <Stack.Screen name="event/[id]" options={{ title: titles.event }} />
        <Stack.Screen name="offer/[id]" options={{ title: titles.offer }} />
        <Stack.Screen name="login" options={{ title: titles.login, presentation: 'modal' }} />
        <Stack.Screen name="reset-password" options={{ title: titles.resetPassword }} />
        <Stack.Screen name="privacy" options={{ title: titles.privacy }} />
        <Stack.Screen name="scan" options={{ title: titles.scan, presentation: 'modal' }} />
        <Stack.Screen name="ticket-check" options={{ title: titles.ticketCheck }} />
        <Stack.Screen name="chat/[id]" options={{ title: titles.chat }} />
        <Stack.Screen name="chat/new" options={{ title: titles.newDirect }} />
        <Stack.Screen name="chat/group" options={{ title: titles.group }} />
        <Stack.Screen name="chat/poll" options={{ title: titles.poll }} />
        <Stack.Screen name="preferences" options={{ title: titles.preferences }} />
        <Stack.Screen name="live" options={{ title: titles.live }} />
        <Stack.Screen name="admin/users" options={{ title: titles.adminUsers }} />
        <Stack.Screen name="admin/signup-qr" options={{ title: titles.signupQr }} />
        <Stack.Screen name="expenses/index" options={{ title: titles.expenses }} />
        <Stack.Screen name="expenses/[id]" options={{ title: titles.expense }} />
      </Stack>
    </OPhaseProvider>
  );
}

/** Build without EXPO_PUBLIC_PB_URL: the app needs its server, so say how to set it. */
function MissingServer() {
  const t = useT();
  return (
    <ThemedView style={styles.missing}>
      <ThemedText type="subtitle">{t.missingServer.title}</ThemedText>
      <ThemedText>{t.missingServer.text}</ThemedText>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  missing: { flex: 1, justifyContent: 'center', padding: Spacing.four, gap: Spacing.three },
});
