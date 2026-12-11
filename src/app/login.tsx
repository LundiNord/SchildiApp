import { router } from 'expo-router';
import { useState } from 'react';

import { ThemedText } from '@/components/themed-text';
import { PrivacyLink } from '@/components/privacy-link';
import { Button, Chip, Field, Row, Screen } from '@/components/ui';
import { LanguageSwitch } from '@/components/language-switch';
import { useT } from '@/i18n';
import { describeError, useOPhase } from '@/store/ophase-store';

export default function LoginScreen() {
  const { login, signup } = useOPhase();
  const t = useT();
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const valid = email.includes('@') && password.length >= 8 && (mode === 'login' || (name.trim().length > 0 && code.trim().length > 0));

  const submit = async () => {
    if (!valid || busy) return;
    setBusy(true);
    setError(undefined);
    try {
      if (mode === 'login') await login(email, password);
      else await signup(name, email, password, code);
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
              autoCapitalize="none"
              autoCorrect={false}
            />
          </Row>
          <ThemedText type="small" themeColor="textSecondary">
            {t.login.codeHint}
          </ThemedText>
        </>
      )}
      <Row>
        <Field
          placeholder={t.login.email}
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          autoComplete="email"
          inputMode="email"
        />
      </Row>
      <Row>
        <Field
          placeholder={t.login.password}
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
          onSubmitEditing={submit}
        />
      </Row>
      {error && <ThemedText type="small">{error}</ThemedText>}
      <Row>
        <Button label={busy ? t.common.wait : mode === 'login' ? t.login.submitLogin : t.login.submitSignup} onPress={submit} disabled={!valid || busy} />
      </Row>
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
