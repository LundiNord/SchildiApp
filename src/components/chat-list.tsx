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
import { useT } from '@/i18n';


/** All chats of this account: "Infos" and "Alle" first, then groups and direct chats by activity. */
export function ChatList() {
  const { state, auth } = useOPhase();
  const names = usePersonNames();
  const unread = useUnreadCounts();
  const [showQr, setShowQr] = useState(false);
  const t = useT();

  const chats = useMemo(
    () => sortChats(state.chats.filter((c) => isVisibleChat(c, auth?.id)), state.messages),
    [state.chats, state.messages, auth?.id],
  );

  if (!auth) {
    return (
      <Screen title={t.tabs.chat}>
        <LoginPrompt text={t.chat.loginPrompt} />
      </Screen>
    );
  }

  return (
    <Screen title={t.tabs.chat}>
      <Row>
        <Button label={t.chat.direct} onPress={() => router.push('/chat/new')} />
        <Button label={t.chat.newGroup} variant="secondary" onPress={() => router.push('/chat/group')} />
        <Button label={showQr ? t.chat.hideQr : t.chat.myQr} variant="secondary" onPress={() => setShowQr(!showQr)} />
      </Row>
      {showQr && (
        <Card>
          <ThemedText type="small" themeColor="textSecondary">
            {t.chat.qrHint}
          </ThemedText>
          <UserQrCode user={auth} />
        </Card>
      )}

      {chats.length === 0 && <ThemedText themeColor="textSecondary">{t.chat.none}</ThemedText>}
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
                {chatTitle(chat, auth.id, names, t)}
              </ThemedText>
              {badge ? (
                <View style={styles.badge} accessibilityLabel={t.chat.unread(badge)}>
                  <ThemedText type="smallBold" style={styles.badgeText}>
                    {badge}
                  </ThemedText>
                </View>
              ) : null}
            </View>
            {last ? (
              <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
                {last.authorId === auth.id ? t.common.you : last.authorName}: {last.text} · {formatDate(last.createdAt)}
              </ThemedText>
            ) : (
              <ThemedText type="small" themeColor="textSecondary">
                {t.chat.kindHint[chat.kind]}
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
