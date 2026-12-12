import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { ThemedText } from '@/components/themed-text';
import { Button, Field, Row, Screen } from '@/components/ui';
import { getPb } from '@/backend/pb';
import { useT } from '@/i18n';
import { describeError } from '@/store/ophase-store';

/** Opened from the link in the password reset mail (server/pb_hooks/mail.pb.js). */
export default function ResetPasswordScreen() {
  const t = useT();
  const { token } = useLocalSearchParams<{ token?: string }>();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string>();

  const mismatch = confirm.length > 0 && confirm !== password;
  const valid = !!token && password.length >= 8 && confirm === password;

  const submit = async () => {
    if (!valid || busy) return;
    setBusy(true);
    setError(undefined);
    try {
      await getPb().collection('users').confirmPasswordReset(token!, password, confirm);
      setDone(true);
    } catch (err) {
      const data = (err as { response?: { data?: Record<string, unknown> } })?.response?.data;
      setError(data?.token ? t.reset.invalid : describeError(err));
    } finally {
      setBusy(false);
    }
  };

  const toLogin = () => router.replace('/login');

  if (!token) {
    return (
      <Screen title={t.screens.resetPassword} inTabs={false}>
        <ThemedText type="small">{t.reset.missing}</ThemedText>
        <Row>
          <Button label={t.reset.toLogin} onPress={toLogin} />
        </Row>
      </Screen>
    );
  }

  return (
    <Screen title={t.screens.resetPassword} inTabs={false}>
      {done ? (
        <>
          <ThemedText type="small">{t.reset.done}</ThemedText>
          <Row>
            <Button label={t.reset.toLogin} onPress={toLogin} />
          </Row>
        </>
      ) : (
        <>
          <ThemedText type="small" themeColor="textSecondary">
            {t.reset.intro}
          </ThemedText>
          <Row>
            <Field
              placeholder={t.login.password}
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              autoComplete="new-password"
            />
          </Row>
          <Row>
            <Field
              placeholder={t.reset.confirm}
              value={confirm}
              onChangeText={setConfirm}
              secureTextEntry
              autoComplete="new-password"
              onSubmitEditing={submit}
            />
          </Row>
          {mismatch && <ThemedText type="small">{t.reset.mismatch}</ThemedText>}
          {error && <ThemedText type="small">{error}</ThemedText>}
          <Row>
            <Button label={busy ? t.common.wait : t.reset.submit} onPress={submit} disabled={!valid || busy} />
          </Row>
          {error === t.reset.invalid && (
            <Row>
              <Button label={t.reset.newLink} variant="secondary" onPress={() => router.replace('/login?forgot=1')} />
            </Row>
          )}
        </>
      )}
    </Screen>
  );
}
