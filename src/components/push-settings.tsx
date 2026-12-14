import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';

import { getPb } from '@/backend/pb';
import { ThemedText } from '@/components/themed-text';
import { Button, Card, Checkbox, Row } from '@/components/ui';
import { useI18n } from '@/i18n';
import { disablePush, enablePush, pushStatus, updatePush } from '@/push/push';
import { NO_TOPICS, type PushStatus, type PushTopics } from '@/push/types';
import { describeError, useOPhase } from '@/store/ophase-store';

/** What a device gets when notifications are turned on: everything except "Alle" */
const DEFAULT_TOPICS: PushTopics = { alle: false, events: true, news: true, live: true };

/** Turn notifications on or off for this device (web app and Android app), and choose what for. */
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
      setStatus({ state: 'unsupported', ...NO_TOPICS });
    }
  }, []);

  useEffect(() => {
    if (!auth) return;
    let cancelled = false;
    pushStatus(getPb()).then(
      (s) => !cancelled && setStatus(s),
      () => !cancelled && setStatus({ state: 'unsupported', ...NO_TOPICS }),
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
      const message = err instanceof Error ? err.message : '';
      // A refused permission prompt shows up as the "blocked" state
      if (message.startsWith('permission')) return;
      // The distributor app didn't answer or refused, e.g. because it was never opened
      setError(message.startsWith('unifiedpush') ? t.push.unifiedPushFailed : describeError(err));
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
          <ThemedText type="small">
            {status.via === 'unifiedpush' ? p.onVia(status.distributorName ?? 'UnifiedPush') : p.on}
          </ThemedText>
          {(['events', 'news', 'live', 'alle'] as (keyof PushTopics)[]).map((topic) => (
            <Row key={topic}>
              <Checkbox
                checked={status[topic]}
                onPress={() => !busy && run(() => updatePush(getPb(), { [topic]: !status[topic] }))}
              />
              <ThemedText type="small">{p.topics[topic]}</ThemedText>
            </Row>
          ))}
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
              onPress={() => run(() => enablePush(getPb(), { lang, ...DEFAULT_TOPICS }))}
            />
          </Row>
          {!!status.distributors?.length && (
            <>
              <ThemedText type="small" themeColor="textSecondary">
                {p.unifiedPush}
              </ThemedText>
              <Row>
                {status.distributors.map((d) => (
                  <Button
                    key={d.id}
                    label={p.turnOnVia(d.name)}
                    variant="secondary"
                    disabled={busy}
                    onPress={() => run(() => enablePush(getPb(), { lang, ...DEFAULT_TOPICS }, d.id))}
                  />
                ))}
              </Row>
            </>
          )}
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
