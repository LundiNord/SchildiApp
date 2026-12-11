import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { ThemedText } from '@/components/themed-text';
import { Button, Field, Row, Screen } from '@/components/ui';
import { useT } from '@/i18n';
import { canCreatePoll, useOPhase } from '@/store/ophase-store';

const MIN_OPTIONS = 2;
const MAX_OPTIONS = 6;

/** Tutors and admins start a poll in a chat (?chatId=…). */
export default function NewPollScreen() {
  const { chatId } = useLocalSearchParams<{ chatId: string }>();
  const { state, auth, ready, dispatch } = useOPhase();
  const chat = state.chats.find((c) => c.id === chatId);
  const [question, setQuestion] = useState('');
  const [options, setOptions] = useState(['', '']);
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

  const filled = options.map((o) => o.trim()).filter(Boolean);
  const valid = question.trim().length > 0 && filled.length >= MIN_OPTIONS;
  const setOption = (i: number, text: string) => setOptions((list) => list.map((o, j) => (j === i ? text : o)));

  const create = async () => {
    if (!valid || busy) return;
    setBusy(true);
    const ok = await dispatch({ type: 'createPoll', chatId: chat.id, question, options: filled });
    setBusy(false);
    if (ok) router.back();
  };

  return (
    <Screen title={t.screens.poll} inTabs={false}>
      <ThemedText type="small" themeColor="textSecondary">
        {t.newPoll.hint(chat.name)}
      </ThemedText>
      <ThemedText type="smallBold">{t.newPoll.question}</ThemedText>
      <Row>
        <Field placeholder={t.newPoll.questionPlaceholder} value={question} onChangeText={setQuestion} maxLength={200} />
      </Row>
      <ThemedText type="smallBold">{t.newPoll.answers}</ThemedText>
      {options.map((option, i) => (
        <Row key={i}>
          <Field placeholder={t.newPoll.answer(i + 1)} value={option} onChangeText={(text) => setOption(i, text)} maxLength={100} />
          {options.length > MIN_OPTIONS && (
            <Button label="✕" variant="secondary" onPress={() => setOptions((list) => list.filter((_, j) => j !== i))} />
          )}
        </Row>
      ))}
      {options.length < MAX_OPTIONS && (
        <Row>
          <Button label={t.newPoll.addAnswer} variant="secondary" onPress={() => setOptions((list) => [...list, ''])} />
        </Row>
      )}
      <Row>
        <Button label={busy ? t.newPoll.starting : t.newPoll.start} onPress={create} disabled={!valid || busy} />
      </Row>
    </Screen>
  );
}
