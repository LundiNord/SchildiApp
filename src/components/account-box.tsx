import { router } from 'expo-router';
import { useState } from 'react';

import { isRemote } from '@/backend/pb';
import { ThemedText } from '@/components/themed-text';
import { Button, Card, Row } from '@/components/ui';
import { describeError, useOPhase } from '@/store/ophase-store';

/** Shows who is logged in (server mode) with log in / log out buttons. */
export function AccountBox() {
  const { auth, logout, deleteAccount } = useOPhase();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string>();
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
            {!confirmDelete && <Button label="Konto löschen" variant="secondary" onPress={() => setConfirmDelete(true)} />}
          </Row>
          {confirmDelete && (
            <>
              <ThemedText type="small">
                Dein Konto, deine Tickets und deine Chatnachrichten werden endgültig gelöscht.
              </ThemedText>
              <Row>
                <Button
                  label="Ja, endgültig löschen"
                  variant="danger"
                  onPress={async () => {
                    try {
                      await deleteAccount();
                    } catch (err) {
                      setError(describeError(err));
                    }
                  }}
                />
                <Button label="Abbrechen" variant="secondary" onPress={() => setConfirmDelete(false)} />
              </Row>
            </>
          )}
          {error && <ThemedText type="small">{error}</ThemedText>}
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
