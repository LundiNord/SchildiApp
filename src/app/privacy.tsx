import { ThemedText } from '@/components/themed-text';
import { Card, Screen } from '@/components/ui';
import { PRIVACY_SECTIONS } from '@/data/privacy';

export default function PrivacyScreen() {
  return (
    <Screen title="Datenschutz" inTabs={false}>
      <ThemedText type="subtitle">Datenschutzerklärung</ThemedText>
      {PRIVACY_SECTIONS.map((section) => (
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
