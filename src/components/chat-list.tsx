import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { LoginPrompt } from '@/components/account-box';
import { ThemedText } from '@/components/themed-text';
import { Button, Card, Row, Screen } from '@/components/ui';
import { Accent, Spacing } from '@/constants/theme';
import { UserQrCode } from '@/components/user-qr';
import {
  chatTitle,
  formatDate,
  isVisibleChat,
  lastMessage,
  sortChats,
  useOPhase,
  usePersonNames,
  useUnreadCounts,
} from '@/store/ophase-store';
import { formatUnread } from '@/store/read-marks';

const KIND_HINT = {
  broadcast: 'Infos von den Tutor:innen',
  open: 'Alle zusammen',
  group: 'Gruppe',
  direct: 'Direktnachricht',
} as const;

/** All chats of this account: "Infos" and "Alle" first, then groups and direct chats by activity. */
export function ChatList() {
  const { state, auth } = useOPhase();
  const names = usePersonNames();
  const unread = useUnreadCounts();
  const [showQr, setShowQr] = useState(false);

  const chats = useMemo(
    () => sortChats(state.chats.filter((c) => isVisibleChat(c, auth?.id)), state.messages),
    [state.chats, state.messages, auth?.id],
  );

  if (!auth) {
    return (
      <Screen title="Chat">
        <LoginPrompt text="Melde dich an, um mit den anderen Erstis und den Tutor:innen zu schreiben." />
      </Screen>
    );
  }

  return (
    <Screen title="Chat">
      <Row>
        <Button label="Direktnachricht" onPress={() => router.push('/chat/new')} />
        <Button label="Neue Gruppe" variant="secondary" onPress={() => router.push('/chat/group')} />
        <Button label={showQr ? 'QR-Code ausblenden' : 'Mein QR-Code'} variant="secondary" onPress={() => setShowQr(!showQr)} />
      </Row>
      {showQr && (
        <Card>
          <ThemedText type="small" themeColor="textSecondary">
            Lass andere diesen Code scannen, damit sie dir schreiben oder dich zu einer Gruppe hinzufügen können.
          </ThemedText>
          <UserQrCode user={auth} />
        </Card>
      )}

      {chats.length === 0 && <ThemedText themeColor="textSecondary">Noch keine Chats.</ThemedText>}
      {chats.map((chat) => {
        const last = lastMessage(state.messages, chat.id);
        const badge = formatUnread(
          unread.perChat.get(chat.id) ?? 0,
          state.messages.filter((m) => m.chatId === chat.id).length,
          state.messageHasMore[chat.id],
        );
        return (
          <Card key={chat.id} onPress={() => router.push({ pathname: '/chat/[id]', params: { id: chat.id } })}>
            <View style={styles.titleRow}>
              <ThemedText type="smallBold" style={styles.title}>
                {chatTitle(chat, auth.id, names)}
              </ThemedText>
              {badge ? (
                <View style={styles.badge} accessibilityLabel={`${badge} ungelesen`}>
                  <ThemedText type="smallBold" style={styles.badgeText}>
                    {badge}
                  </ThemedText>
                </View>
              ) : null}
            </View>
            {last ? (
              <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
                {last.authorId === auth.id ? 'Du' : last.authorName}: {last.text} · {formatDate(last.createdAt)}
              </ThemedText>
            ) : (
              <ThemedText type="small" themeColor="textSecondary">
                {KIND_HINT[chat.kind]}
              </ThemedText>
            )}
          </Card>
        );
      })}
    </Screen>
  );
}

const styles = StyleSheet.create({
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  title: { flex: 1 },
  badge: { backgroundColor: Accent, borderRadius: Spacing.three, minWidth: 24, paddingHorizontal: Spacing.two, alignItems: 'center' },
  badgeText: { color: '#ffffff' },
});
