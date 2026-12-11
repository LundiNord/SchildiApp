import { router } from 'expo-router';

import { isRemote } from '@/backend/pb';
import { ThemedText } from '@/components/themed-text';
import { Button, Card, Row } from '@/components/ui';
import { useOPhase } from '@/store/ophase-store';

/** Shows who is logged in (server mode) with log in / log out buttons. */
export function AccountBox() {
  const { auth, logout } = useOPhase();
  if (!isRemote) return null;
  return (
    <Card>
      {auth ? (
        <>
          <ThemedText>
            Angemeldet als {auth.name}
            {auth.role === 'tutor' ? ' (Tutor:in)' : ''}
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {auth.email}
          </ThemedText>
          <Row>
            <Button label="Abmelden" variant="secondary" onPress={logout} />
          </Row>
        </>
      ) : (
        <>
          <ThemedText>Nicht angemeldet</ThemedText>
          <Row>
            <Button label="Anmelden" onPress={() => router.push('/login')} />
          </Row>
        </>
      )}
    </Card>
  );
}

/** Placeholder for features that need an account. */
export function LoginPrompt({ text }: { text: string }) {
  return (
    <Card>
      <ThemedText>{text}</ThemedText>
      <Row>
        <Button label="Anmelden oder Konto erstellen" onPress={() => router.push('/login')} />
      </Row>
    </Card>
  );
}
