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
  findTrustChat,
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
import type { Chat, Id } from '@/data/types';


/**
 * All chats of this account: "Infos" and "Alle" first, then groups and direct chats by activity.
 * Erstis always find "Vertrauensperson" (a confidential chat with the admins) right after the two,
 * even before they have written there; the chat is created on the first tap.
 */
export function ChatList() {
  const { state, auth, openTrustChat } = useOPhase();
  const names = usePersonNames();
  const unread = useUnreadCounts();
  const [showQr, setShowQr] = useState(false);
  const [opening, setOpening] = useState(false);
  const t = useT();
  const isErsti = auth?.role === 'ersti';
  const ownTrust = auth && isErsti ? findTrustChat(state.chats, auth.id) : undefined;

  const chats = useMemo(
    () =>
      sortChats(
        state.chats.filter((c) => isVisibleChat(c, auth?.id) && c.id !== ownTrust?.id),
        state.messages,
      ),
    [state.chats, state.messages, auth?.id, ownTrust?.id],
  );

  if (!auth) {
    return (
      <Screen title={t.tabs.chat}>
        <LoginPrompt text={t.chat.loginPrompt} />
      </Screen>
    );
  }

  const openTrust = async () => {
    if (opening) return;
    setOpening(true);
    const id = await openTrustChat();
    setOpening(false);
    if (id) router.push({ pathname: '/chat/[id]', params: { id } });
  };
  const pinned = chats.filter((c) => c.kind === 'broadcast' || c.kind === 'open');
  const rest = chats.filter((c) => c.kind !== 'broadcast' && c.kind !== 'open');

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

      {chats.length === 0 && !isErsti && <ThemedText themeColor="textSecondary">{t.chat.none}</ThemedText>}
      {pinned.map((chat) => (
        <ChatCard key={chat.id} chat={chat} names={names} unread={unread.perChat.get(chat.id) ?? 0} />
      ))}
      {isErsti &&
        (ownTrust ? (
          <ChatCard chat={ownTrust} names={names} unread={unread.perChat.get(ownTrust.id) ?? 0} hint={t.chat.trustHint} />
        ) : (
          <Card onPress={openTrust}>
            <ThemedText type="smallBold">{t.chat.trust}</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {opening ? t.common.wait : t.chat.trustHint}
            </ThemedText>
          </Card>
        ))}
      {rest.map((chat) => (
        <ChatCard key={chat.id} chat={chat} names={names} unread={unread.perChat.get(chat.id) ?? 0} />
      ))}
    </Screen>
  );
}

/** One chat in the list: title, unread badge and the newest message (or what kind of chat it is). */
function ChatCard({
  chat,
  names,
  unread,
  hint,
}: {
  chat: Chat;
  names: Map<Id, string>;
  /** Unread messages in this chat on this device */
  unread: number;
  hint?: string;
}) {
  const { state, auth } = useOPhase();
  const t = useT();
  const last = lastMessage(state.messages, chat.id);
  const badge = formatUnread(
    unread,
    state.messages.filter((m) => m.chatId === chat.id).length,
    state.messageHasMore[chat.id],
  );
  return (
    <Card onPress={() => router.push({ pathname: '/chat/[id]', params: { id: chat.id } })}>
      <View style={styles.titleRow}>
        <ThemedText type="smallBold" style={styles.title}>
          {chatTitle(chat, auth?.id, names, t)}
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
          {last.authorId === auth?.id ? t.common.you : last.authorName}: {last.text} · {formatDate(last.createdAt)}
        </ThemedText>
      ) : (
        <ThemedText type="small" themeColor="textSecondary">
          {hint ?? t.chat.kindHint[chat.kind]}
        </ThemedText>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  title: { flex: 1 },
  badge: { backgroundColor: Accent, borderRadius: Spacing.three, minWidth: 24, paddingHorizontal: Spacing.two, alignItems: 'center' },
  badgeText: { color: '#ffffff' },
});
