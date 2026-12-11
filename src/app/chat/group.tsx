import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';

import { ThemedText } from '@/components/themed-text';
import { Button, Card, Chip, Field, Row, Screen } from '@/components/ui';
import { UserQrScanner } from '@/components/user-qr';
import type { Chat, Id } from '@/data/types';
import { localeTag, useT } from '@/i18n';
import { useOPhase, usePersonNames } from '@/store/ophase-store';

/** Create a group (no id) or see and edit one (?id=…). Only the creator edits; others may leave. */
export default function GroupScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { state, ready } = useOPhase();
  const t = useT();
  const chat = id ? state.chats.find((c) => c.id === id && c.kind === 'group') : undefined;

  if (!ready) return null;
  if (id && !chat) {
    return (
      <Screen title={t.screens.group} inTabs={false}>
        <ThemedText>{t.group.notFound}</ThemedText>
        <Row>
          <Button label={t.common.back} variant="secondary" onPress={() => router.back()} />
        </Row>
      </Screen>
    );
  }
  return <GroupEditor key={id ?? 'new'} chat={chat} />;
}

function GroupEditor({ chat }: { chat?: Chat }) {
  const { state, auth, dispatch } = useOPhase();
  const names = usePersonNames();
  const t = useT();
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
    return [...ids].sort((a, b) => (names.get(a) ?? '~').localeCompare(names.get(b) ?? '~', localeTag()));
  }, [state.tutors, state.erstis, memberIds, meId, names]);

  const label = (personId: Id) => names.get(personId) ?? t.group.newPerson;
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
      <Screen title={t.screens.group} inTabs={false}>
        <ThemedText>{t.errors.loginFirst}</ThemedText>
      </Screen>
    );
  }

  if (!isCreator && chat) {
    return (
      <Screen title={chat.name || t.screens.group} inTabs={false}>
        <ThemedText type="smallBold">{t.chat.members}</ThemedText>
        {chat.memberIds.map((m) => (
          <ThemedText key={m}>
            {m === meId ? t.common.you : (names.get(m) ?? t.group.unknown)}
            {m === chat.createdBy ? ` ${t.group.creator}` : ''}
          </ThemedText>
        ))}
        <Row>
          <Button
            label={t.group.leave}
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
    <Screen title={chat ? t.group.edit : t.chat.newGroup} inTabs={false}>
      <Field placeholder={t.group.name} value={name} onChangeText={setName} maxLength={100} />

      <ThemedText type="smallBold">{t.group.memberCount(memberIds.length + 1)}</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {t.group.hint}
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
            <Button label={t.common.cancel} variant="secondary" onPress={() => setScanning(false)} />
          </Row>
        </>
      ) : (
        <Row>
          <Button label={t.group.addByQr} variant="secondary" onPress={() => setScanning(true)} />
        </Row>
      )}

      <Row>
        <Button label={chat ? t.common.save : t.group.create} disabled={busy || !name.trim()} onPress={save} />
      </Row>

      {chat && (
        <Card>
          {!confirmDelete ? (
            <Row>
              <Button label={t.group.delete} variant="secondary" onPress={() => setConfirmDelete(true)} />
            </Row>
          ) : (
            <>
              <ThemedText type="small">{t.group.deleteConfirmText}</ThemedText>
              <Row>
                <Button
                  label={t.common.yesDelete}
                  variant="danger"
                  disabled={busy}
                  onPress={() => run({ type: 'deleteChat', chatId: chat.id }, () => router.dismissAll())}
                />
                <Button label={t.common.cancel} variant="secondary" onPress={() => setConfirmDelete(false)} />
              </Row>
            </>
          )}
        </Card>
      )}
    </Screen>
  );
}
