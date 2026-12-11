import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, type ScrollViewInstance, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { isRemote } from '@/backend/pb';
import { LoginPrompt } from '@/components/account-box';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Button, Field, Row } from '@/components/ui';
import { Accent, BottomTabInset, MaxContentWidth, Spacing, TopTabInset } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { formatDate, useOPhase } from '@/store/ophase-store';

/** One shared chat for Erstis and tutors. */
export function ChatView() {
  const { state, dispatch, auth, error, clearError } = useOPhase();
  const theme = useTheme();
  const [text, setText] = useState('');
  const scroll = useRef<ScrollViewInstance>(null);
  const myId = isRemote ? auth?.id : (state.meId ?? 'local');
  const canModerate = state.role === 'tutor' && (!isRemote || auth?.role === 'tutor');

  useEffect(() => {
    const t = setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 50);
    return () => clearTimeout(t);
  }, [state.messages.length]);

  const send = async () => {
    if (!text.trim()) return;
    const ok = await dispatch({ type: 'sendMessage', text });
    if (ok) setText('');
  };

  if (isRemote && !auth) {
    return (
      <ThemedView style={styles.screen}>
        <SafeAreaView style={[styles.safe, styles.padded]}>
          <ThemedText type="subtitle">Chat</ThemedText>
          <LoginPrompt text="Melde dich an, um mit den anderen Erstis und den Tutor:innen zu schreiben." />
        </SafeAreaView>
      </ThemedView>
    );
  }

  return (
    <ThemedView style={styles.screen}>
      <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
        <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView ref={scroll} contentContainerStyle={styles.list}>
            <ThemedText type="subtitle">Chat</ThemedText>
            {error && (
              <Pressable onPress={clearError}>
                <ThemedText type="small">{error}</ThemedText>
              </Pressable>
            )}
            {state.messages.length === 0 && (
              <ThemedText themeColor="textSecondary">Noch keine Nachrichten. Sag hallo! 👋</ThemedText>
            )}
            {state.messages.map((m) => {
              const mine = m.authorId === myId;
              return (
                <View key={m.id} style={[styles.bubbleRow, mine && styles.mineRow]}>
                  <View
                    style={[
                      styles.bubble,
                      { backgroundColor: mine ? Accent : theme.backgroundElement },
                    ]}>
                    {!mine && (
                      <ThemedText type="smallBold">
                        {m.authorName}
                        {m.authorIsTutor ? ' 🐢' : ''}
                      </ThemedText>
                    )}
                    <ThemedText style={mine ? styles.onAccent : undefined}>{m.text}</ThemedText>
                    <View style={styles.meta}>
                      <ThemedText type="small" style={mine ? styles.onAccentDim : undefined} themeColor="textSecondary">
                        {formatDate(m.createdAt)}
                      </ThemedText>
                      {(mine || canModerate) && (
                        <Pressable
                          onPress={() => dispatch({ type: 'removeMessage', messageId: m.id })}
                          accessibilityLabel="Nachricht löschen"
                          hitSlop={8}>
                          <ThemedText type="small" style={mine ? styles.onAccentDim : undefined} themeColor="textSecondary">
                            Löschen
                          </ThemedText>
                        </Pressable>
                      )}
                    </View>
                  </View>
                </View>
              );
            })}
          </ScrollView>
          <View style={styles.composer}>
            <Row>
              <Field placeholder="Nachricht…" value={text} onChangeText={setText} onSubmitEditing={send} maxLength={2000} />
              <Button label="Senden" onPress={send} disabled={!text.trim()} />
            </Row>
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, flexDirection: 'row', justifyContent: 'center' },
  safe: { flex: 1, maxWidth: MaxContentWidth },
  padded: { padding: Spacing.three, paddingTop: TopTabInset + Spacing.four, gap: Spacing.three },
  flex: { flex: 1 },
  list: { padding: Spacing.three, paddingTop: TopTabInset + Spacing.four, gap: Spacing.two },
  bubbleRow: { flexDirection: 'row' },
  mineRow: { justifyContent: 'flex-end' },
  bubble: { maxWidth: '85%', borderRadius: Spacing.three, padding: Spacing.two, paddingHorizontal: Spacing.three },
  meta: { flexDirection: 'row', gap: Spacing.three, justifyContent: 'space-between' },
  onAccent: { color: '#ffffff' },
  onAccentDim: { color: '#e6f2ea' },
  composer: { padding: Spacing.three, paddingBottom: BottomTabInset + Spacing.three },
});
