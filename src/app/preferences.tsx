import { router } from 'expo-router';
import { useState } from 'react';

import { ThemedText } from '@/components/themed-text';
import { Button, Chip, Field, Row, Screen } from '@/components/ui';
import type { AlcoholChoice, DietChoice } from '@/data/types';
import { useT } from '@/i18n';
import { useMyPreferences, useOPhase } from '@/store/ophase-store';

const ALCOHOL: AlcoholChoice[] = ['yes', 'no', 'unknown'];
const DIET: DietChoice[] = ['all', 'vegetarian', 'vegan', 'unknown'];

/**
 * An Ersti's answers for planning: asked once on first opening the app (see ersti/_layout.tsx),
 * changeable later under "Hilfe". Every answer is voluntary; only admins see them.
 */
export default function PreferencesScreen() {
  const { auth, ready, state } = useOPhase();
  const t = useT();
  if (!ready) return null;
  if (!auth || auth.role !== 'ersti') {
    return (
      <Screen title={t.screens.preferences} inTabs={false}>
        <ThemedText>{t.prefs.onlyErstis}</ThemedText>
        <Row>
          <Button label={t.common.back} variant="secondary" onPress={leave} />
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
  const t = useT();

  const save = async () => {
    if (!alcohol || !diet || busy) return;
    setBusy(true);
    const ok = await dispatch({ type: 'savePreferences', alcohol, diet, note });
    setBusy(false);
    if (ok) leave();
  };

  return (
    <Screen title={t.screens.preferences} inTabs={false}>
      <ThemedText>{mine ? t.prefs.changeAnytime : t.prefs.welcome}</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {t.prefs.voluntary}
      </ThemedText>

      <ThemedText type="smallBold">{t.prefs.alcoholQuestion}</ThemedText>
      <Row>
        {ALCOHOL.map((choice) => (
          <Chip key={choice} label={t.prefs.alcohol[choice]} selected={alcohol === choice} onPress={() => setAlcohol(choice)} />
        ))}
      </Row>

      <ThemedText type="smallBold">{t.prefs.dietQuestion}</ThemedText>
      <Row>
        {DIET.map((choice) => (
          <Chip key={choice} label={t.prefs.diet[choice]} selected={diet === choice} onPress={() => setDiet(choice)} />
        ))}
      </Row>

      <ThemedText type="smallBold">{t.prefs.noteQuestion}</ThemedText>
      <Row>
        <Field
          placeholder={t.prefs.notePlaceholder}
          value={note}
          onChangeText={setNote}
          multiline
          maxLength={500}
        />
      </Row>
      <ThemedText type="small" themeColor="textSecondary">
        {t.prefs.noHealthData}
      </ThemedText>

      <Row>
        <Button label={busy ? t.common.saving : t.common.save} onPress={save} disabled={!alcohol || !diet || busy} />
      </Row>
      {!alcohol || !diet ? (
        <ThemedText type="small" themeColor="textSecondary">
          {t.prefs.answerBoth}
        </ThemedText>
      ) : null}
    </Screen>
  );
}
