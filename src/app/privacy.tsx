import { useState } from 'react';

import { LinkText } from '@/components/links';
import { ThemedText } from '@/components/themed-text';
import { Button, Card, Row, Screen } from '@/components/ui';
import { PRIVACY_SECTIONS } from '@/data/privacy';
import { useI18n } from '@/i18n';

export default function PrivacyScreen() {
  const { lang, t } = useI18n();
  // Translations aren't binding, so readers can switch to the German original
  const [showGerman, setShowGerman] = useState(false);
  const translated = lang !== 'de';
  const sections = PRIVACY_SECTIONS[translated && showGerman ? 'de' : lang];

  return (
    <Screen title={t.screens.privacy} inTabs={false}>
      <ThemedText type="subtitle">{t.common.privacyPolicy}</ThemedText>
      {translated && showGerman && (
        <Row>
          <Button label={t.common.showTranslation} variant="secondary" onPress={() => setShowGerman(false)} />
        </Row>
      )}
      {sections.map((section, index) => (
        <Card key={section.title}>
          <ThemedText type="smallBold">{section.title}</ThemedText>
          {section.paragraphs.map((p, i) => (
            <ThemedText key={i} type="small">
              {p}
            </ThemedText>
          ))}
          {section.links?.map((link) => (
            <LinkText key={link.url} url={link.url} label={link.label} />
          ))}
          {/* The first section of a translation is the note that only German applies */}
          {translated && !showGerman && index === 0 && (
            <Row>
              <Button label={t.common.showGermanVersion} variant="secondary" onPress={() => setShowGerman(true)} />
            </Row>
          )}
        </Card>
      ))}
    </Screen>
  );
}
