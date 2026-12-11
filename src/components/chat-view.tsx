import { useEffect, useMemo, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, type ScrollViewInstance, StyleSheet, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Button, Field, Row } from '@/components/ui';
import { Accent, MaxContentWidth, Spacing } from '@/constants/theme';
import { type Chat, isStaff } from '@/data/types';
import { useTheme } from '@/hooks/use-theme';
import { canWrite, formatDate, useOPhase } from '@/store/ophase-store';

/** Standard iOS navigation bar height, below the status bar */
const IOS_HEADER = 44;

/** The messages of one chat with a composer; shown below the stack header. */
export function ChatView({ chat }: { chat: Chat }) {
  const { state, dispatch, auth, error, clearError } = useOPhase();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [text, setText] = useState('');
  const scroll = useRef<ScrollViewInstance>(null);
  const myId = auth?.id;
  // Tutors moderate the shared chats; in groups and direct chats only your own messages
  const canModerate = isStaff(auth?.role) && (chat.kind === 'open' || chat.kind === 'broadcast');
  const messages = useMemo(() => state.messages.filter((m) => m.chatId === chat.id), [state.messages, chat.id]);

  useEffect(() => {
    const t = setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 50);
    return () => clearTimeout(t);
  }, [messages.length]);

  const send = async () => {
    if (!text.trim()) return;
    const ok = await dispatch({ type: 'sendMessage', chatId: chat.id, text });
    if (ok) setText('');
  };

  return (
    <ThemedView style={styles.screen}>
      <SafeAreaView style={styles.safe} edges={['left', 'right', 'bottom']}>
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          keyboardVerticalOffset={insets.top + IOS_HEADER}>
          <ScrollView ref={scroll} contentContainerStyle={styles.list}>
            {error && (
              <Pressable onPress={clearError}>
                <ThemedText type="small">{error}</ThemedText>
              </Pressable>
            )}
            {messages.length === 0 && (
              <ThemedText themeColor="textSecondary">
                {chat.kind === 'broadcast' ? 'Noch keine Infos.' : 'Noch keine Nachrichten. Sag hallo! 👋'}
              </ThemedText>
            )}
            {messages.map((m) => {
              const mine = m.authorId === myId;
              return (
                <View key={m.id} style={[styles.bubbleRow, mine && styles.mineRow]}>
                  <View style={[styles.bubble, { backgroundColor: mine ? Accent : theme.backgroundElement }]}>
                    {!mine && chat.kind !== 'direct' && (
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
            {canWrite(chat, auth) ? (
              <Row>
                <Field placeholder="Nachricht…" value={text} onChangeText={setText} onSubmitEditing={send} maxLength={2000} />
                <Button label="Senden" onPress={send} disabled={!text.trim()} />
              </Row>
            ) : (
              <ThemedText type="small" themeColor="textSecondary">
                Hier schreiben nur die Tutor:innen.
              </ThemedText>
            )}
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, flexDirection: 'row', justifyContent: 'center' },
  safe: { flex: 1, maxWidth: MaxContentWidth },
  flex: { flex: 1 },
  list: { padding: Spacing.three, gap: Spacing.two },
  bubbleRow: { flexDirection: 'row' },
  mineRow: { justifyContent: 'flex-end' },
  bubble: { maxWidth: '85%', borderRadius: Spacing.three, padding: Spacing.two, paddingHorizontal: Spacing.three },
  meta: { flexDirection: 'row', gap: Spacing.three, justifyContent: 'space-between' },
  onAccent: { color: '#ffffff' },
  onAccentDim: { color: '#e6f2ea' },
  composer: { padding: Spacing.three },
});
