import { useEffect, useMemo, useRef, useState } from 'react';
import { KeyboardAvoidingView, Pressable, ScrollView, type ScrollViewInstance, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';

import { ConfirmDialog } from '@/components/confirm-dialog';
import { PollCard } from '@/components/poll-card';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Button, Field, Row } from '@/components/ui';
import { Accent, MaxContentWidth, Spacing } from '@/constants/theme';
import { type Chat, isStaff } from '@/data/types';
import { useTheme } from '@/hooks/use-theme';
import { useT } from '@/i18n';
import {
  canCreatePoll,
  canWrite,
  chatTimeline,
  formatDate,
  QUICK_REACTIONS,
  reactionSummary,
  useOPhase,
} from '@/store/ophase-store';

/** The messages of one chat with a composer; shown below the stack header. */
export function ChatView({ chat }: { chat: Chat }) {
  const { state, dispatch, auth, error, clearError, loadOlderMessages, markRead, readMarks } = useOPhase();
  const theme = useTheme();
  const t = useT();
  // The stack header above this view (status bar included), which the keyboard offset must skip
  const headerHeight = useHeaderHeight();
  const [text, setText] = useState('');
  // The message whose emoji row is open (long press or "Reagieren")
  const [pickerFor, setPickerFor] = useState<string>();
  // The message waiting for "Yes, delete"
  const [deleting, setDeleting] = useState<string>();
  const [deleteBusy, setDeleteBusy] = useState(false);
  const scroll = useRef<ScrollViewInstance>(null);
  // Whether the newest message is in view; then the list stays at the bottom when it gets shorter
  // (keyboard opens) instead of hiding the newest messages behind the composer
  const atBottom = useRef(true);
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

  // Set while a message is on its way, so a double tap (or Enter plus the button) sends it once
  const [sending, setSending] = useState(false);
  const send = async () => {
    if (!text.trim() || sending) return;
    setSending(true);
    const ok = await dispatch({ type: 'sendMessage', chatId: chat.id, text });
    setSending(false);
    if (ok) setText('');
  };

  return (
    <ThemedView style={styles.screen}>
      <SafeAreaView style={styles.safe} edges={['left', 'right', 'bottom']}>
        {/* Both platforms: Android apps are edge-to-edge, so the window no longer resizes for the keyboard */}
        <KeyboardAvoidingView style={styles.flex} behavior="padding" keyboardVerticalOffset={headerHeight}>
          <ScrollView
            ref={scroll}
            contentContainerStyle={styles.list}
            scrollEventThrottle={100}
            onScroll={({ nativeEvent: { contentOffset, layoutMeasurement, contentSize } }) => {
              atBottom.current = contentOffset.y + layoutMeasurement.height >= contentSize.height - 48;
            }}
            onLayout={() => {
              if (atBottom.current) scroll.current?.scrollToEnd({ animated: false });
            }}>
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
              const reactions = reactionSummary(state.reactions, m.id, myId);
              const react = (key: string) => {
                setPickerFor(undefined);
                dispatch({ type: 'toggleReaction', messageId: m.id, key });
              };
              return (
                <View key={m.id} style={[styles.bubbleRow, mine && styles.mineRow]}>
                  <View style={[styles.column, mine && styles.mineColumn]}>
                    <Pressable
                      onLongPress={auth ? () => setPickerFor(m.id) : undefined}
                      delayLongPress={350}
                      style={[styles.bubble, { backgroundColor: mine ? Accent : theme.backgroundElement }]}>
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
                        {auth && (
                          <Pressable
                            onPress={() => setPickerFor(pickerFor === m.id ? undefined : m.id)}
                            accessibilityLabel={t.chat.react}
                            hitSlop={8}>
                            <ThemedText type="small" style={mine ? styles.onAccentDim : undefined} themeColor="textSecondary">
                              {t.chat.react}
                            </ThemedText>
                          </Pressable>
                        )}
                        {(mine || canModerate) && (
                          <Pressable
                            onPress={() => setDeleting(m.id)}
                            accessibilityLabel={t.chat.deleteMessage}
                            hitSlop={8}>
                            <ThemedText type="small" style={mine ? styles.onAccentDim : undefined} themeColor="textSecondary">
                              {t.common.delete}
                            </ThemedText>
                          </Pressable>
                        )}
                      </View>
                    </Pressable>
                    {reactions.length > 0 && (
                      <View style={styles.reactions}>
                        {reactions.map((r) => (
                          <Pressable
                            key={r.key}
                            disabled={!auth}
                            onPress={() => react(r.key)}
                            accessibilityRole="button"
                            accessibilityState={{ selected: r.mine }}
                            accessibilityLabel={t.chat.reactionLabel(r.key, r.count, r.names)}
                            style={({ pressed }) => [
                              styles.chip,
                              { backgroundColor: theme.backgroundElement, borderColor: r.mine ? Accent : 'transparent' },
                              pressed && styles.pressed,
                            ]}>
                            <ThemedText type="small">
                              {r.key} {r.count}
                            </ThemedText>
                          </Pressable>
                        ))}
                      </View>
                    )}
                    {pickerFor === m.id && (
                      <View style={[styles.reactions, styles.picker, { backgroundColor: theme.backgroundElement }]}>
                        {QUICK_REACTIONS.map((key) => (
                          <Pressable
                            key={key}
                            onPress={() => react(key)}
                            accessibilityRole="button"
                            accessibilityLabel={key}
                            hitSlop={4}
                            style={({ pressed }) => [styles.pick, pressed && styles.pressed]}>
                            <ThemedText>{key}</ThemedText>
                          </Pressable>
                        ))}
                        <Pressable
                          onPress={() => setPickerFor(undefined)}
                          accessibilityLabel={t.common.close}
                          hitSlop={4}
                          style={styles.pick}>
                          <ThemedText type="small" themeColor="textSecondary">
                            ✕
                          </ThemedText>
                        </Pressable>
                      </View>
                    )}
                  </View>
                </View>
              );
            })}
          </ScrollView>
          <View style={styles.composer}>
            {canWrite(chat, auth) ? (
              <Row>
                <Field placeholder={t.chat.messagePlaceholder} value={text} onChangeText={setText} onSubmitEditing={send} maxLength={2000} />
                <Button label={t.chat.send} onPress={send} disabled={!text.trim() || sending} />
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
      <ConfirmDialog
        visible={!!deleting}
        title={t.chat.deleteTitle}
        message={t.chat.deleteConfirm}
        confirmLabel={t.common.yesDelete}
        busy={deleteBusy}
        onConfirm={async () => {
          if (!deleting) return;
          setDeleteBusy(true);
          await dispatch({ type: 'removeMessage', messageId: deleting });
          setDeleteBusy(false);
          setDeleting(undefined);
        }}
        onCancel={() => setDeleting(undefined)}
      />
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
  column: { maxWidth: '85%', gap: Spacing.one, alignItems: 'flex-start' },
  mineColumn: { alignItems: 'flex-end' },
  bubble: { borderRadius: Spacing.three, padding: Spacing.two, paddingHorizontal: Spacing.three },
  reactions: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.one },
  chip: { borderRadius: Spacing.three, borderWidth: 1.5, paddingHorizontal: Spacing.two, paddingVertical: Spacing.half },
  picker: { borderRadius: Spacing.three, paddingHorizontal: Spacing.two, paddingVertical: Spacing.one, alignItems: 'center' },
  pick: { paddingHorizontal: Spacing.one },
  pressed: { opacity: 0.6 },
  meta: { flexDirection: 'row', gap: Spacing.three, justifyContent: 'space-between' },
  onAccent: { color: '#ffffff' },
  onAccentDim: { color: '#e6f2ea' },
  composer: { padding: Spacing.three },
  older: { alignItems: 'center' },
});
