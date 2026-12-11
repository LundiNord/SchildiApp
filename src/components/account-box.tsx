import { router } from 'expo-router';
import { useState } from 'react';

import { ThemedText } from '@/components/themed-text';
import { Button, Card, Row } from '@/components/ui';
import { useT } from '@/i18n';
import { describeError, useOPhase } from '@/store/ophase-store';

/** Shows who is logged in (server mode) with log in / log out buttons. */
export function AccountBox() {
  const { auth, logout, deleteAccount } = useOPhase();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const t = useT();
  return (
    <Card>
      {auth ? (
        <>
          <ThemedText>
            {t.account.loggedInAs(auth.name)}
            {auth.role === 'admin' ? t.account.roleAdmin : auth.role === 'tutor' ? t.account.roleTutor : ''}
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {auth.email}
          </ThemedText>
          <Row>
            <Button label={t.account.logout} variant="secondary" onPress={logout} />
            {!confirmDelete && <Button label={t.account.deleteAccount} variant="secondary" onPress={() => setConfirmDelete(true)} />}
          </Row>
          {confirmDelete && (
            <>
              <ThemedText type="small">
                {t.account.deleteWarning}
              </ThemedText>
              <Row>
                <Button
                  label={busy ? t.common.wait : t.account.deleteConfirm}
                  variant="danger"
                  disabled={busy}
                  onPress={async () => {
                    if (busy) return;
                    setBusy(true);
                    setError(undefined);
                    try {
                      await deleteAccount();
                    } catch (err) {
                      setError(describeError(err));
                    } finally {
                      setBusy(false);
                    }
                  }}
                />
                <Button label={t.common.cancel} variant="secondary" onPress={() => setConfirmDelete(false)} />
              </Row>
            </>
          )}
          {error && <ThemedText type="small">{error}</ThemedText>}
        </>
      ) : (
        <>
          <ThemedText>{t.account.notLoggedIn}</ThemedText>
          <Row>
            <Button label={t.common.login} onPress={() => router.push('/login')} />
          </Row>
        </>
      )}
    </Card>
  );
}

/** Placeholder for features that need an account. */
export function LoginPrompt({ text }: { text: string }) {
  const t = useT();
  return (
    <Card>
      <ThemedText>{text}</ThemedText>
      <Row>
        <Button label={t.common.loginOrSignup} onPress={() => router.push('/login')} />
      </Row>
    </Card>
  );
}
