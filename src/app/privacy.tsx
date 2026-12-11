import { ThemedText } from '@/components/themed-text';
import { Card, Screen } from '@/components/ui';
import { PRIVACY_SECTIONS } from '@/data/privacy';
import { useI18n } from '@/i18n';

export default function PrivacyScreen() {
  const { lang, t } = useI18n();
  return (
    <Screen title={t.screens.privacy} inTabs={false}>
      <ThemedText type="subtitle">{t.common.privacyPolicy}</ThemedText>
      {PRIVACY_SECTIONS[lang].map((section) => (
        <Card key={section.title}>
          <ThemedText type="smallBold">{section.title}</ThemedText>
          {section.paragraphs.map((p, i) => (
            <ThemedText key={i} type="small">
              {p}
            </ThemedText>
          ))}
        </Card>
      ))}
    </Screen>
  );
}
