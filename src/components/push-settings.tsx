import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';

import { getPb } from '@/backend/pb';
import { ThemedText } from '@/components/themed-text';
import { Button, Card, Checkbox, Row } from '@/components/ui';
import { useI18n } from '@/i18n';
import { disablePush, enablePush, pushStatus, updatePush } from '@/push/push';
import type { PushStatus } from '@/push/types';
import { describeError, useOPhase } from '@/store/ophase-store';

/** Turn chat notifications on or off for this device (web app and Android app). */
export function PushSettings() {
  const { auth } = useOPhase();
  const { lang, t } = useI18n();
  const [status, setStatus] = useState<PushStatus>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const refresh = useCallback(async () => {
    try {
      setStatus(await pushStatus(getPb()));
    } catch {
      setStatus({ state: 'unsupported', alle: false });
    }
  }, []);

  useEffect(() => {
    if (!auth) return;
    let cancelled = false;
    pushStatus(getPb()).then(
      (s) => !cancelled && setStatus(s),
      () => !cancelled && setStatus({ state: 'unsupported', alle: false }),
    );
    return () => {
      cancelled = true;
    };
  }, [auth]);

  // Notifications come in the app's language: tell the server when it changes
  const sentLang = useRef(lang);
  useEffect(() => {
    if (status?.state !== 'on' || sentLang.current === lang) return;
    sentLang.current = lang;
    updatePush(getPb(), { lang }).catch(() => {});
  }, [lang, status?.state]);

  if (!auth || !status) return null;

  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setError(undefined);
    try {
      await work();
    } catch (err) {
      // A refused permission prompt shows up as the "blocked" state
      if (!(err instanceof Error && err.message.startsWith('permission'))) setError(describeError(err));
    } finally {
      await refresh();
      setBusy(false);
    }
  };

  const p = t.push;
  return (
    <Card>
      <ThemedText type="smallBold">{p.title}</ThemedText>
      {status.state === 'on' ? (
        <>
          <ThemedText type="small">{p.on}</ThemedText>
          <Row>
            <Checkbox
              checked={status.alle}
              onPress={() => !busy && run(() => updatePush(getPb(), { alle: !status.alle }))}
            />
            <ThemedText type="small">{p.alle}</ThemedText>
          </Row>
          <Row>
            <Button label={p.turnOff} variant="secondary" disabled={busy} onPress={() => run(() => disablePush(getPb()))} />
          </Row>
        </>
      ) : status.state === 'off' ? (
        <>
          <ThemedText type="small" themeColor="textSecondary">
            {p.what}
          </ThemedText>
          <Row>
            <Button
              label={busy ? t.common.wait : p.turnOn}
              disabled={busy}
              onPress={() => run(() => enablePush(getPb(), { lang, alle: false }))}
            />
          </Row>
        </>
      ) : (
        <ThemedText type="small" themeColor="textSecondary">
          {status.state === 'denied' && Platform.OS !== 'web' ? p.deniedApp : p.states[status.state]}
        </ThemedText>
      )}
      {error && <ThemedText type="small">{error}</ThemedText>}
    </Card>
  );
}
