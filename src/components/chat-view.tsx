import { useEffect, useMemo, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, type ScrollViewInstance, StyleSheet, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';

import { PollCard } from '@/components/poll-card';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Button, Field, Row } from '@/components/ui';
import { Accent, MaxContentWidth, Spacing } from '@/constants/theme';
import { type Chat, isStaff } from '@/data/types';
import { useTheme } from '@/hooks/use-theme';
import { useT } from '@/i18n';
import { canCreatePoll, canWrite, chatTimeline, formatDate, useOPhase } from '@/store/ophase-store';

/** Standard iOS navigation bar height, below the status bar */
const IOS_HEADER = 44;

/** The messages of one chat with a composer; shown below the stack header. */
export function ChatView({ chat }: { chat: Chat }) {
  const { state, dispatch, auth, error, clearError, loadOlderMessages, markRead, readMarks } = useOPhase();
  const theme = useTheme();
  const t = useT();
  const insets = useSafeAreaInsets();
  const [text, setText] = useState('');
  const scroll = useRef<ScrollViewInstance>(null);
  const myId = auth?.id;
  // Tutors moderate the shared chats; in groups and direct chats only your own messages
  const canModerate = isStaff(auth?.role) && (chat.kind === 'open' || chat.kind === 'broadcast');
  // Messages and polls, oldest first
  const timeline = useMemo(
    () => chatTimeline(state.messages, state.polls, chat.id),
    [state.messages, state.polls, chat.id],
  );

  const [loadingOlder, setLoadingOlder] = useState(false);
  // Unknown (e.g. a chat that appeared after start) counts as "maybe": the button finds out
  const hasOlder = state.messageHasMore[chat.id] !== false;
  const newest = timeline[timeline.length - 1];
  const newestKey = newest ? `${newest.kind}:${newest.item.id}` : '';

  // Follow new messages at the bottom; older ones loaded above don't move the view
  useEffect(() => {
    const t = setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 50);
    return () => clearTimeout(t);
  }, [newestKey]);

  // What's on screen counts as read (on this device), also once the read marks have loaded
  const marksReady = !!readMarks;
  useEffect(() => {
    markRead(chat.id);
  }, [chat.id, newestKey, markRead, marksReady]);

  const loadOlder = async () => {
    setLoadingOlder(true);
    await loadOlderMessages(chat.id);
    setLoadingOlder(false);
  };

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
            {hasOlder && (state.messagesLoaded || timeline.length > 0) && (
              <View style={styles.older}>
                <Button
                  label={loadingOlder ? t.chat.loading : t.chat.loadOlder}
                  variant="secondary"
                  onPress={loadOlder}
                  disabled={loadingOlder}
                />
              </View>
            )}
            {timeline.length === 0 && !hasOlder && (
              <ThemedText themeColor="textSecondary">
                {chat.kind === 'broadcast' ? t.chat.noInfos : chat.kind === 'trust' && chat.createdBy === auth?.id ? t.chat.trustHint : t.chat.noMessages}
              </ThemedText>
            )}
            {timeline.map((entry) => {
              if (entry.kind === 'poll') return <PollCard key={`poll-${entry.item.id}`} poll={entry.item} />;
              const m = entry.item;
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
                          accessibilityLabel={t.chat.deleteMessage}
                          hitSlop={8}>
                          <ThemedText type="small" style={mine ? styles.onAccentDim : undefined} themeColor="textSecondary">
                            {t.common.delete}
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
                <Field placeholder={t.chat.messagePlaceholder} value={text} onChangeText={setText} onSubmitEditing={send} maxLength={2000} />
                <Button label={t.chat.send} onPress={send} disabled={!text.trim()} />
                {canCreatePoll(chat, auth) && (
                  <Button
                    label={t.chat.poll}
                    variant="secondary"
                    onPress={() => router.push({ pathname: '/chat/poll', params: { chatId: chat.id } })}
                  />
                )}
              </Row>
            ) : (
              <ThemedText type="small" themeColor="textSecondary">
                {t.chat.tutorsOnly}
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
  older: { alignItems: 'center' },
});
