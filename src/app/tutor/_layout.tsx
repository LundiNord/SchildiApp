import { useState } from 'react';

import { isRemote } from '@/backend/pb';
import { AccountBox, LoginPrompt } from '@/components/account-box';
import AppTabs from '@/components/app-tabs';
import { RoleSwitch } from '@/components/role-switch';
import { TUTOR_TABS } from '@/components/tabs-config';
import { ThemedText } from '@/components/themed-text';
import { Button, Row, Screen } from '@/components/ui';
import { useOPhase } from '@/store/ophase-store';

export default function TutorLayout() {
  const { auth, ready } = useOPhase();
  if (!ready) return null;
  if (isRemote && auth?.role !== 'tutor') return <TutorGate />;
  return <AppTabs tabs={TUTOR_TABS} />;
}

/** Server mode: tutor tools need a tutor account. */
function TutorGate() {
  const { auth, refreshAuth } = useOPhase();
  const [checking, setChecking] = useState(false);
  return (
    <Screen title="Tutor:innen" inTabs={false}>
      {!auth ? (
        <LoginPrompt text="Für die Tutor:innen-Ansicht musst du angemeldet sein." />
      ) : (
        <>
          <ThemedText>
            Dein Konto ist noch nicht als Tutor:in freigeschaltet. Bitte eine Admin-Person, im PocketBase-Dashboard
            bei deinem Konto die Rolle „tutor“ zu setzen.
          </ThemedText>
          <Row>
            <Button
              label={checking ? 'Prüfe…' : 'Erneut prüfen'}
              disabled={checking}
              onPress={async () => {
                setChecking(true);
                await refreshAuth().catch(() => undefined);
                setChecking(false);
              }}
            />
          </Row>
          <AccountBox />
        </>
      )}
      <RoleSwitch />
    </Screen>
  );
}
