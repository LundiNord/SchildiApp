import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';

import { ThemedText } from '@/components/themed-text';
import { Button, Card, Chip, Field, Row, Screen } from '@/components/ui';
import { UserQrScanner } from '@/components/user-qr';
import type { Chat, Id } from '@/data/types';
import { useOPhase, usePersonNames } from '@/store/ophase-store';

/** Create a group (no id) or see and edit one (?id=…). Only the creator edits; others may leave. */
export default function GroupScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { state, ready } = useOPhase();
  const chat = id ? state.chats.find((c) => c.id === id && c.kind === 'group') : undefined;

  if (!ready) return null;
  if (id && !chat) {
    return (
      <Screen title="Gruppe" inTabs={false}>
        <ThemedText>Diese Gruppe gibt es nicht (mehr), oder du bist nicht dabei.</ThemedText>
        <Row>
          <Button label="Zurück" variant="secondary" onPress={() => router.back()} />
        </Row>
      </Screen>
    );
  }
  return <GroupEditor key={id ?? 'new'} chat={chat} />;
}

function GroupEditor({ chat }: { chat?: Chat }) {
  const { state, auth, dispatch } = useOPhase();
  const names = usePersonNames();
  const meId = auth?.id;
  const isCreator = !chat || chat.createdBy === meId;
  const [name, setName] = useState(chat?.name ?? '');
  const [memberIds, setMemberIds] = useState<Id[]>(chat?.memberIds.filter((m) => m !== meId) ?? []);
  const [scanning, setScanning] = useState(false);
  // Secret codes of people added by QR code: the server's proof that you met them
  const [qrCodes, setQrCodes] = useState<Record<Id, string>>({});
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  // Everyone this account can see, plus anyone already picked (e.g. by QR code)
  const candidates = useMemo(() => {
    const ids = new Set([...state.tutors, ...state.erstis].map((p) => p.id));
    memberIds.forEach((m) => ids.add(m));
    if (meId) ids.delete(meId);
    return [...ids].sort((a, b) => (names.get(a) ?? '~').localeCompare(names.get(b) ?? '~', 'de'));
  }, [state.tutors, state.erstis, memberIds, meId, names]);

  const label = (personId: Id) => names.get(personId) ?? 'Neue Person (per QR-Code)';
  const toggle = (personId: Id) =>
    setMemberIds((ids) => (ids.includes(personId) ? ids.filter((x) => x !== personId) : [...ids, personId]));

  const run = async (action: Parameters<typeof dispatch>[0], after: () => void) => {
    setBusy(true);
    const ok = await dispatch(action);
    setBusy(false);
    if (ok) after();
  };

  if (!auth) {
    return (
      <Screen title="Gruppe" inTabs={false}>
        <ThemedText>Bitte melde dich zuerst an.</ThemedText>
      </Screen>
    );
  }

  if (!isCreator && chat) {
    return (
      <Screen title={chat.name || 'Gruppe'} inTabs={false}>
        <ThemedText type="smallBold">Mitglieder</ThemedText>
        {chat.memberIds.map((m) => (
          <ThemedText key={m}>
            {m === meId ? 'Du' : (names.get(m) ?? 'Unbekannt')}
            {m === chat.createdBy ? ' (hat die Gruppe erstellt)' : ''}
          </ThemedText>
        ))}
        <Row>
          <Button
            label="Gruppe verlassen"
            variant="danger"
            disabled={busy}
            onPress={() => run({ type: 'leaveChat', chatId: chat.id }, () => router.dismissAll())}
          />
        </Row>
      </Screen>
    );
  }

  const save = () =>
    chat
      ? run({ type: 'updateGroup', chatId: chat.id, name, memberIds, qrCodes }, () => router.back())
      : run({ type: 'createGroup', name, memberIds, qrCodes }, () => router.back());

  return (
    <Screen title={chat ? 'Gruppe bearbeiten' : 'Neue Gruppe'} inTabs={false}>
      <Field placeholder="Name der Gruppe" value={name} onChangeText={setName} maxLength={100} />

      <ThemedText type="smallBold">Mitglieder ({memberIds.length + 1} mit dir)</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        Tippe Leute an, um sie hinzuzufügen. Andere Erstis findest du hier, sobald ihr in einer gemeinsamen Gruppe seid;
        sonst scanne ihren QR-Code (unter Chat → Mein QR-Code).
      </ThemedText>
      <Row>
        {candidates.map((personId) => (
          <Chip key={personId} label={label(personId)} selected={memberIds.includes(personId)} onPress={() => toggle(personId)} />
        ))}
      </Row>

      {scanning ? (
        <>
          <UserQrScanner
            onScan={(userId, qrCode) => {
              if (userId !== meId) {
                setMemberIds((ids) => (ids.includes(userId) ? ids : [...ids, userId]));
                if (qrCode) setQrCodes((codes) => ({ ...codes, [userId]: qrCode }));
              }
              setScanning(false);
            }}
          />
          <Row>
            <Button label="Abbrechen" variant="secondary" onPress={() => setScanning(false)} />
          </Row>
        </>
      ) : (
        <Row>
          <Button label="Per QR-Code hinzufügen" variant="secondary" onPress={() => setScanning(true)} />
        </Row>
      )}

      <Row>
        <Button label={chat ? 'Speichern' : 'Gruppe erstellen'} disabled={busy || !name.trim()} onPress={save} />
      </Row>

      {chat && (
        <Card>
          {!confirmDelete ? (
            <Row>
              <Button label="Gruppe löschen" variant="secondary" onPress={() => setConfirmDelete(true)} />
            </Row>
          ) : (
            <>
              <ThemedText type="small">Gruppe und alle Nachrichten darin für alle löschen?</ThemedText>
              <Row>
                <Button
                  label="Ja, löschen"
                  variant="danger"
                  disabled={busy}
                  onPress={() => run({ type: 'deleteChat', chatId: chat.id }, () => router.dismissAll())}
                />
                <Button label="Abbrechen" variant="secondary" onPress={() => setConfirmDelete(false)} />
              </Row>
            </>
          )}
        </Card>
      )}
    </Screen>
  );
}
