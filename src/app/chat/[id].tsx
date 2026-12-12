import { router, Stack, useLocalSearchParams } from 'expo-router';
import { Pressable } from 'react-native';

import { ChatView } from '@/components/chat-view';
import { ThemedText } from '@/components/themed-text';
import { Button, Row, Screen } from '@/components/ui';
import { useT } from '@/i18n';
import { chatTitle, isVisibleChat, useOPhase, usePersonNames } from '@/store/ophase-store';

export default function ChatScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { state, auth, ready } = useOPhase();
  const names = usePersonNames();
  const t = useT();
  const chat = state.chats.find((c) => c.id === id);

  if (!ready) return null;

  if (!chat || !isVisibleChat(chat, auth?.id)) {
    return (
      <Screen title={t.screens.chat} inTabs={false}>
        <ThemedText>{t.chat.notFound}</ThemedText>
        <Row>
          <Button label={t.common.back} variant="secondary" onPress={() => router.back()} />
        </Row>
      </Screen>
    );
  }

  return (
    <>
      <Stack.Screen
        options={{
          title: chatTitle(chat, auth?.id, names, t),
          headerRight:
            chat.kind === 'group'
              ? () => (
                  <Pressable
                    onPress={() => router.push({ pathname: '/chat/group', params: { id: chat.id } })}
                    accessibilityRole="button"
                    hitSlop={8}>
                    <ThemedText type="smallBold">{t.chat.members}</ThemedText>
                  </Pressable>
                )
              : undefined,
        }}
      />
      <ChatView chat={chat} />
    </>
  );
}
