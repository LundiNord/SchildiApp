import { router } from 'expo-router';

import { AccountBox } from '@/components/account-box';
import { LinkText } from '@/components/links';
import { PrivacyLink } from '@/components/privacy-link';
import { ThemedText } from '@/components/themed-text';
import { Card, Screen } from '@/components/ui';
import { CONTACTS, FAQ } from '@/data/info';
import { ALCOHOL_LABELS, DIET_LABELS, useMyPreferences, useOPhase } from '@/store/ophase-store';

export default function ErstiInfoScreen() {
  return (
    <Screen title="Hilfe & FAQ">
      <AccountBox />
      <MyPreferences />
      <ThemedText type="smallBold">Häufige Fragen</ThemedText>
      {FAQ.map((item) => (
        <Card key={item.q}>
          <ThemedText type="smallBold">{item.q}</ThemedText>
          <ThemedText type="small">{item.a}</ThemedText>
        </Card>
      ))}

      <ThemedText type="smallBold">Hier findest du Hilfe</ThemedText>
      {CONTACTS.map((c) => (
        <Card key={c.name}>
          <ThemedText>{c.name}</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {c.description}
          </ThemedText>
          <LinkText url={c.url} label={c.label} />
        </Card>
      ))}

      <LinkText url="https://studierlangsam.de/" label="studierlangsam.de" />
      <PrivacyLink />
    </Screen>
  );
}

/** The Ersti's own planning answers, with a way to change them. */
function MyPreferences() {
  const { auth } = useOPhase();
  const mine = useMyPreferences();
  if (auth?.role !== 'ersti') return null;
  return (
    <Card onPress={() => router.push('/preferences')}>
      <ThemedText type="smallBold">Meine Angaben</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {mine
          ? `Alkohol: ${ALCOHOL_LABELS[mine.alcohol]} · Essen: ${DIET_LABELS[mine.diet]}${mine.note ? ' · mit Notiz' : ''}.`
          : 'Noch keine Angaben.'}{' '}
        Tippen zum Ändern. Nur Admins sehen sie.
      </ThemedText>
    </Card>
  );
}
