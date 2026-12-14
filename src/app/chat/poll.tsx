import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { emptyPoll, PollFields, pollReady } from '@/components/poll-fields';
import { ThemedText } from '@/components/themed-text';
import { Button, Row, Screen } from '@/components/ui';
import { useT } from '@/i18n';
import { canCreatePoll, useOPhase } from '@/store/ophase-store';

/** Tutors and admins start a poll in a chat (?chatId=…). */
export default function NewPollScreen() {
  const { chatId } = useLocalSearchParams<{ chatId: string }>();
  const { state, auth, ready, dispatch } = useOPhase();
  const chat = state.chats.find((c) => c.id === chatId);
  const [draft, setDraft] = useState(emptyPoll);
  const [busy, setBusy] = useState(false);
  const t = useT();

  if (!ready) return null;
  if (!chat || !canCreatePoll(chat, auth)) {
    return (
      <Screen title={t.screens.poll} inTabs={false}>
        <ThemedText>{t.newPoll.notAllowed}</ThemedText>
        <Row>
          <Button label={t.common.back} variant="secondary" onPress={() => router.back()} />
        </Row>
      </Screen>
    );
  }

  const { question, options, valid } = pollReady(draft);

  const create = async () => {
    if (!valid || busy) return;
    setBusy(true);
    const ok = await dispatch({ type: 'createPoll', chatId: chat.id, question, options });
    setBusy(false);
    if (ok) router.back();
  };

  return (
    <Screen title={t.screens.poll} inTabs={false}>
      <ThemedText type="small" themeColor="textSecondary">
        {t.newPoll.hint(chat.name)}
      </ThemedText>
      <PollFields value={draft} onChange={setDraft} />
      <Row>
        <Button label={busy ? t.newPoll.starting : t.newPoll.start} onPress={create} disabled={!valid || busy} />
      </Row>
    </Screen>
  );
}
