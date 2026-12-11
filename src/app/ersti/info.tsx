import { AccountBox } from '@/components/account-box';
import { LinkText } from '@/components/links';
import { PrivacyLink } from '@/components/privacy-link';
import { RoleSwitch } from '@/components/role-switch';
import { ThemedText } from '@/components/themed-text';
import { Card, Screen } from '@/components/ui';
import { CONTACTS, FAQ } from '@/data/info';

export default function ErstiInfoScreen() {
  return (
    <Screen title="Hilfe & FAQ">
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
      <AccountBox />
      <PrivacyLink />
      <RoleSwitch />
    </Screen>
  );
}
