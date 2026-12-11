import { ThemedText } from '@/components/themed-text';
import { Chip, Row } from '@/components/ui';
import { type LangPref, useI18n } from '@/i18n';

// Language names stay in their own language, so they can be found either way
const OPTIONS: { pref: LangPref; label?: string }[] = [
  { pref: 'de', label: 'Deutsch' },
  { pref: 'en', label: 'English' },
  { pref: 'system' },
];

/** Deutsch / English / like the device. */
export function LanguageSwitch() {
  const { pref, setPref, t } = useI18n();
  return (
    <>
      <ThemedText type="smallBold">{t.language.title}</ThemedText>
      <Row>
        {OPTIONS.map((o) => (
          <Chip key={o.pref} label={o.label ?? t.language.system} selected={pref === o.pref} onPress={() => setPref(o.pref)} />
        ))}
      </Row>
    </>
  );
}
