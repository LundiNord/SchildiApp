import { router } from 'expo-router';
import { useState } from 'react';

import { ThemedText } from '@/components/themed-text';
import { PrivacyLink } from '@/components/privacy-link';
import { Button, Chip, Field, Row, Screen } from '@/components/ui';
import { describeError, useOPhase } from '@/store/ophase-store';

export default function LoginScreen() {
  const { login, signup } = useOPhase();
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
    <Screen title="Anmelden" inTabs={false}>
      <Row>
        <Chip label="Anmelden" selected={mode === 'login'} onPress={() => setMode('login')} />
        <Chip label="Neues Konto" selected={mode === 'signup'} onPress={() => setMode('signup')} />
      </Row>
      {mode === 'signup' && (
        <>
          <ThemedText type="small" themeColor="textSecondary">
            Dein Name ist im Chat sichtbar und steht auf deinen Tickets. Ein Vorname reicht.
          </ThemedText>
          <Row>
            <Field placeholder="Name" value={name} onChangeText={setName} autoComplete="name" />
          </Row>
          <Row>
            <Field
              placeholder="Aktivierungscode"
              value={code}
              onChangeText={setCode}
              autoCapitalize="none"
              autoCorrect={false}
            />
          </Row>
          <ThemedText type="small" themeColor="textSecondary">
            Den Aktivierungscode bekommst du von den Tutor:innen, z. B. bei der Begrüßung. Tutor:innen nutzen
            ihren eigenen Code, damit ist das Konto gleich freigeschaltet.
          </ThemedText>
        </>
      )}
      <Row>
        <Field
          placeholder="E-Mail"
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          autoComplete="email"
          inputMode="email"
        />
      </Row>
      <Row>
        <Field
          placeholder="Passwort (mind. 8 Zeichen)"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
          onSubmitEditing={submit}
        />
      </Row>
      {error && <ThemedText type="small">{error}</ThemedText>}
      <Row>
        <Button label={busy ? 'Einen Moment…' : mode === 'login' ? 'Anmelden' : 'Konto erstellen'} onPress={submit} disabled={!valid || busy} />
      </Row>
      {mode === 'signup' && (
        <ThemedText type="small" themeColor="textSecondary">
          Mit dem Erstellen des Kontos speichern wir Name und E-Mail-Adresse, um Tickets und Chat zu ermöglichen.
        </ThemedText>
      )}
      <PrivacyLink />
      {mode === 'signup' && (
        <ThemedText type="small" themeColor="textSecondary">
          Tutor:in? Erstelle ganz normal ein Konto. Eine Admin-Person schaltet dich dann als Tutor:in frei.
        </ThemedText>
      )}
    </Screen>
  );
}
