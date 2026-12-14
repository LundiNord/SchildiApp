import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';

import { CredentialForm, offerToSavePassword } from '@/components/credential-form';
import { ThemedText } from '@/components/themed-text';
import { PrivacyLink } from '@/components/privacy-link';
import { Button, Chip, Field, Row, Screen } from '@/components/ui';
import { LanguageSwitch } from '@/components/language-switch';
import { getPb } from '@/backend/pb';
import { QrScanner } from '@/components/user-qr';
import { parseSignupLink } from '@/data/signup-link';
import { useT } from '@/i18n';
import { describeError, useOPhase } from '@/store/ophase-store';

export default function LoginScreen() {
  const { login, signup } = useOPhase();
  const t = useT();
  // ?code=… comes from an admin's sign-up QR code (app/admin/signup-qr.tsx): straight to "Neues Konto"
  const params = useLocalSearchParams<{ forgot?: string; code?: string }>();
  const linkCode = (params.code ?? '').trim();
  const [mode, setMode] = useState<'login' | 'signup' | 'forgot'>(
    linkCode ? 'signup' : params.forgot ? 'forgot' : 'login',
  );
  // "Passwort vergessen" only when the server can send mail (server/pb_hooks/mail.pb.js)
  const [canReset, setCanReset] = useState(false);
  const [resetSent, setResetSent] = useState(false);

  useEffect(() => {
    let active = true;
    getPb()
      .send<{ passwordReset?: boolean }>('/api/schildi/mail', { method: 'GET' })
      .then((res) => active && setCanReset(!!res.passwordReset))
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState(linkCode);
  const [scanning, setScanning] = useState(false);

  // The same screen opened again by another link (e.g. the web app was already open)
  const [seenLinkCode, setSeenLinkCode] = useState(linkCode);
  if (linkCode !== seenLinkCode) {
    setSeenLinkCode(linkCode);
    if (linkCode) {
      setCode(linkCode);
      setMode('signup');
    }
  }
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const valid =
    mode === 'forgot'
      ? email.includes('@')
      : email.includes('@') && password.length >= 8 && (mode === 'login' || (name.trim().length > 0 && code.trim().length > 0));

  const submit = async () => {
    if (!valid || busy) return;
    setBusy(true);
    setError(undefined);
    if (mode === 'forgot') {
      try {
        await getPb().collection('users').requestPasswordReset(email.trim());
        // Same answer whether or not the address has an account
        setResetSent(true);
      } catch (err) {
        setError(describeError(err));
      } finally {
        setBusy(false);
      }
      return;
    }
    try {
      if (mode === 'login') await login(email, password);
      else await signup(name, email, password, code);
      await offerToSavePassword(email, password, mode === 'signup' ? name : undefined);
      if (router.canGoBack()) router.back();
      else router.replace('/');
    } catch (err) {
      setError(describeError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen title={t.screens.login} inTabs={false}>
      <Row>
        <Chip label={t.login.tabLogin} selected={mode === 'login'} onPress={() => setMode('login')} />
        <Chip label={t.login.tabSignup} selected={mode === 'signup'} onPress={() => setMode('signup')} />
      </Row>
      {mode === 'forgot' && (
        <ThemedText type="small" themeColor="textSecondary">
          {resetSent ? t.login.resetSent : t.login.resetHint}
        </ThemedText>
      )}
      <CredentialForm>
      {mode === 'signup' && (
        <>
          <ThemedText type="small" themeColor="textSecondary">
            {t.login.nameHint}
          </ThemedText>
          <Row>
            <Field placeholder={t.login.name} value={name} onChangeText={setName} autoComplete="name" />
          </Row>
          <Row>
            <Field
              placeholder={t.login.code}
              value={code}
              onChangeText={setCode}
              autoComplete="off"
              autoCapitalize="none"
              autoCorrect={false}
            />
          </Row>
          <ThemedText type="small" themeColor="textSecondary">
            {t.login.codeHint}
          </ThemedText>
          {scanning ? (
            <>
              <QrScanner
                parse={parseSignupLink}
                onScan={(scanned) => {
                  setCode(scanned);
                  setScanning(false);
                }}
              />
              <ThemedText type="small" themeColor="textSecondary">
                {t.login.scanCodeHint}
              </ThemedText>
              <Row>
                <Button label={t.common.cancel} variant="secondary" onPress={() => setScanning(false)} />
              </Row>
            </>
          ) : (
            <Row>
              <Button label={t.login.scanCode} variant="secondary" onPress={() => setScanning(true)} />
            </Row>
          )}
        </>
      )}
      <Row>
        <Field
          placeholder={t.login.email}
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          autoComplete="username"
          textContentType="username"
          inputMode="email"
        />
      </Row>
      {mode !== 'forgot' && (
      <Row>
        <Field
          placeholder={t.login.password}
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
          textContentType={mode === 'login' ? 'password' : 'newPassword'}
          onSubmitEditing={submit}
        />
      </Row>
      )}
      </CredentialForm>
      {error && <ThemedText type="small">{error}</ThemedText>}
      <Row>
        <Button
          label={
            busy
              ? t.common.wait
              : mode === 'login'
                ? t.login.submitLogin
                : mode === 'signup'
                  ? t.login.submitSignup
                  : t.login.submitReset
          }
          onPress={submit}
          disabled={!valid || busy || (mode === 'forgot' && resetSent)}
        />
      </Row>
      {mode === 'login' && canReset && (
        <Row>
          <Button label={t.login.forgot} variant="secondary" onPress={() => { setMode('forgot'); setResetSent(false); setError(undefined); }} />
        </Row>
      )}
      {mode === 'forgot' && (
        <Row>
          <Button label={t.login.backToLogin} variant="secondary" onPress={() => { setMode('login'); setError(undefined); }} />
        </Row>
      )}
      {mode === 'signup' && (
        <ThemedText type="small" themeColor="textSecondary">
          {t.login.signupNotice}
        </ThemedText>
      )}
      <PrivacyLink />
      <LanguageSwitch />
    </Screen>
  );
}
