import { router } from 'expo-router';
import { useMemo, useState } from 'react';

import { ThemedText } from '@/components/themed-text';
import { Button, Card, Row, Screen } from '@/components/ui';
import { UserQrScanner } from '@/components/user-qr';
import { isStaff } from '@/data/types';
import { localeTag, useT } from '@/i18n';
import { canDirectMessage, useOPhase } from '@/store/ophase-store';

/**
 * Pick someone to write to: tutors, and Erstis you share a group with (tutors reach everyone).
 * Anyone else: scan their personal QR code.
 */
export default function NewDirectChatScreen() {
  const { state, auth, openDirectChat } = useOPhase();
  const [busy, setBusy] = useState(false);
  const [scanning, setScanning] = useState(false);
  const t = useT();

  const people = useMemo(() => {
    const tutorIds = new Set(state.tutors.map((tutor) => tutor.id));
    const all = [
      ...state.tutors.map((p) => ({ ...p, tutor: true })),
      ...state.erstis.map((p) => ({ ...p, tutor: false })),
    ];
    return all
      .filter((p) => canDirectMessage(p.id, auth, state.chats, tutorIds))
      .sort((a, b) => Number(b.tutor) - Number(a.tutor) || a.name.localeCompare(b.name, localeTag()));
  }, [state.tutors, state.erstis, state.chats, auth]);

  const open = async (userId: string, qrCode?: string) => {
    setBusy(true);
    const id = await openDirectChat(userId, qrCode);
    setBusy(false);
    if (id) router.replace({ pathname: '/chat/[id]', params: { id } });
  };

  return (
    <Screen title={t.screens.newDirect} inTabs={false}>
      {!isStaff(auth?.role) && (
        <ThemedText type="small" themeColor="textSecondary">
          {t.chat.directHint}
        </ThemedText>
      )}
      {scanning ? (
        <>
          <UserQrScanner
            onScan={(userId, qrCode) => {
              setScanning(false);
              if (userId !== auth?.id) open(userId, qrCode);
            }}
          />
          <Row>
            <Button label={t.common.cancel} variant="secondary" onPress={() => setScanning(false)} />
          </Row>
        </>
      ) : (
        <Row>
          <Button label={t.screens.scan} variant="secondary" disabled={busy} onPress={() => setScanning(true)} />
        </Row>
      )}
      {people.length === 0 && <ThemedText themeColor="textSecondary">{t.chat.nobody}</ThemedText>}
      {people.map((p) => (
        <Card key={p.id} onPress={busy ? undefined : () => open(p.id)}>
          <ThemedText>
            {p.name}
            {p.tutor ? ' 🐢' : ''}
          </ThemedText>
        </Card>
      ))}
    </Screen>
  );
}
