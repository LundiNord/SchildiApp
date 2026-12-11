import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { ThemedText } from '@/components/themed-text';
import { Button, Field, Row, Screen } from '@/components/ui';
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

  if (!ready) return null;
  if (!chat || !canCreatePoll(chat, auth)) {
    return (
      <Screen title="Neue Umfrage" inTabs={false}>
        <ThemedText>Umfragen starten Tutor:innen und Admins in Chats, in denen sie schreiben dürfen.</ThemedText>
        <Row>
          <Button label="Zurück" variant="secondary" onPress={() => router.back()} />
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
    <Screen title="Neue Umfrage" inTabs={false}>
      <ThemedText type="small" themeColor="textSecondary">
        Alle in „{chat.name || 'diesem Chat'}“ können abstimmen und ihre Stimme ändern. Abgestimmt wird anonym: Alle
        sehen nur, wie viele Stimmen jede Antwort hat. In sehr kleinen Gruppen lässt sich das aber erraten.
      </ThemedText>
      <ThemedText type="smallBold">Frage</ThemedText>
      <Row>
        <Field placeholder="z. B. Welcher Abend passt euch?" value={question} onChangeText={setQuestion} maxLength={200} />
      </Row>
      <ThemedText type="smallBold">Antworten</ThemedText>
      {options.map((option, i) => (
        <Row key={i}>
          <Field placeholder={`Antwort ${i + 1}`} value={option} onChangeText={(t) => setOption(i, t)} maxLength={100} />
          {options.length > MIN_OPTIONS && (
            <Button label="✕" variant="secondary" onPress={() => setOptions((list) => list.filter((_, j) => j !== i))} />
          )}
        </Row>
      ))}
      {options.length < MAX_OPTIONS && (
        <Row>
          <Button label="+ Antwort" variant="secondary" onPress={() => setOptions((list) => [...list, ''])} />
        </Row>
      )}
      <Row>
        <Button label={busy ? 'Startet…' : 'Umfrage starten'} onPress={create} disabled={!valid || busy} />
      </Row>
    </Screen>
  );
}
