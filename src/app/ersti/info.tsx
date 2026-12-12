import { router } from 'expo-router';

import { AccountBox } from '@/components/account-box';
import { LinkText } from '@/components/links';
import { PrivacyLink } from '@/components/privacy-link';
import { PushSettings } from '@/components/push-settings';
import { ThemedText } from '@/components/themed-text';
import { Card, Screen } from '@/components/ui';
import { LanguageSwitch } from '@/components/language-switch';
import { CONTACTS, FAQ } from '@/data/info';
import { useI18n, useT } from '@/i18n';
import { useMyPreferences, useOPhase } from '@/store/ophase-store';

export default function ErstiInfoScreen() {
  const { lang, t } = useI18n();
  return (
    <Screen title={t.help.title}>
      <AccountBox />
      <PushSettings />
      <MyPreferences />
      <LanguageSwitch />
      <ThemedText type="smallBold">{t.help.faq}</ThemedText>
      {FAQ[lang].map((item) => (
        <Card key={item.q}>
          <ThemedText type="smallBold">{item.q}</ThemedText>
          <ThemedText type="small">{item.a}</ThemedText>
        </Card>
      ))}

      <ThemedText type="smallBold">{t.help.contacts}</ThemedText>
      {CONTACTS[lang].map((c) => (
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
  const t = useT();
  if (auth?.role !== 'ersti') return null;
  return (
    <Card onPress={() => router.push('/preferences')}>
      <ThemedText type="smallBold">{t.help.myAnswers}</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {mine ? `${t.prefs.summary(mine.alcohol, mine.diet)}${mine.note ? ` · ${t.prefs.withNote}` : ''}.` : t.prefs.noneYet}{' '}
        {t.help.myAnswersHint}
      </ThemedText>
    </Card>
  );
}
