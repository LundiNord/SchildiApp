import { router } from 'expo-router';
import { useState } from 'react';

import { ThemedText } from '@/components/themed-text';
import { Button, Chip, Field, Row, Screen } from '@/components/ui';
import type { AlcoholChoice, DietChoice } from '@/data/types';
import { ALCOHOL_LABELS, DIET_LABELS, useMyPreferences, useOPhase } from '@/store/ophase-store';

const ALCOHOL: AlcoholChoice[] = ['yes', 'no', 'unknown'];
const DIET: DietChoice[] = ['all', 'vegetarian', 'vegan', 'unknown'];

/**
 * An Ersti's answers for planning: asked once on first opening the app (see ersti/_layout.tsx),
 * changeable later under "Hilfe". Every answer is voluntary; only admins see them.
 */
export default function PreferencesScreen() {
  const { auth, ready, state } = useOPhase();
  if (!ready) return null;
  if (!auth || auth.role !== 'ersti') {
    return (
      <Screen title="Deine Angaben" inTabs={false}>
        <ThemedText>Diese Angaben machen nur angemeldete Erstis.</ThemedText>
        <Row>
          <Button label="Zurück" variant="secondary" onPress={leave} />
        </Row>
      </Screen>
    );
  }
  // Wait for earlier answers, so the form starts with them
  if (!state.preferencesLoaded) return null;
  return <PreferencesForm />;
}

/** Back where the Ersti came from, or into the app after the first-start question. */
function leave() {
  if (router.canGoBack()) router.back();
  else router.replace('/ersti');
}

function PreferencesForm() {
  const { dispatch } = useOPhase();
  const mine = useMyPreferences();
  const [alcohol, setAlcohol] = useState<AlcoholChoice | undefined>(mine?.alcohol);
  const [diet, setDiet] = useState<DietChoice | undefined>(mine?.diet);
  const [note, setNote] = useState(mine?.note ?? '');
  const [busy, setBusy] = useState(false);

  const save = async () => {
    if (!alcohol || !diet || busy) return;
    setBusy(true);
    const ok = await dispatch({ type: 'savePreferences', alcohol, diet, note });
    setBusy(false);
    if (ok) leave();
  };

  return (
    <Screen title="Deine Angaben" inTabs={false}>
      <ThemedText>
        {mine
          ? 'Du kannst deine Angaben jederzeit ändern.'
          : 'Willkommen! Damit wir Essen und Abende besser planen können, ein paar kurze Fragen.'}
      </ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        Alle Angaben sind freiwillig: Wähle „Keine Angabe“, wenn du etwas nicht sagen möchtest. Sehen können sie nur
        die Admins der O-Phase, nicht die anderen Tutor:innen oder Erstis.
      </ThemedText>

      <ThemedText type="smallBold">Möchtest du bei Programmpunkten mit Alkohol dabei sein?</ThemedText>
      <Row>
        {ALCOHOL.map((choice) => (
          <Chip key={choice} label={ALCOHOL_LABELS[choice]} selected={alcohol === choice} onPress={() => setAlcohol(choice)} />
        ))}
      </Row>

      <ThemedText type="smallBold">Wie isst du?</ThemedText>
      <Row>
        {DIET.map((choice) => (
          <Chip key={choice} label={DIET_LABELS[choice]} selected={diet === choice} onPress={() => setDiet(choice)} />
        ))}
      </Row>

      <ThemedText type="smallBold">Sonst noch etwas für die Planung?</ThemedText>
      <Row>
        <Field
          placeholder="Optional, z. B. „komme erst ab Dienstag“"
          value={note}
          onChangeText={setNote}
          multiline
          maxLength={500}
        />
      </Row>
      <ThemedText type="small" themeColor="textSecondary">
        Bitte schreib hier keine Gesundheitsdaten wie Allergien. Sprich die Tutor:innen dafür direkt an.
      </ThemedText>

      <Row>
        <Button label={busy ? 'Speichert…' : 'Speichern'} onPress={save} disabled={!alcohol || !diet || busy} />
      </Row>
      {!alcohol || !diet ? (
        <ThemedText type="small" themeColor="textSecondary">
          Wähle bei beiden Fragen eine Antwort (auch „Keine Angabe“ ist eine).
        </ThemedText>
      ) : null}
    </Screen>
  );
}
