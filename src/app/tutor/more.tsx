import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { isRemote } from '@/backend/pb';
import { AccountBox } from '@/components/account-box';
import { AnnouncementList } from '@/components/announcement-list';
import { PrivacyLink } from '@/components/privacy-link';
import { RoleSwitch } from '@/components/role-switch';
import { ThemedText } from '@/components/themed-text';
import { Button, Card, Chip, Field, Row, Screen } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useMeId, useOPhase } from '@/store/ophase-store';

export default function MoreScreen() {
  return (
    <Screen title="Mehr">
      <Announcements />
      <Team />
      <ThemedText type="smallBold">Konto & Ansicht</ThemedText>
      <AccountBox />
      {!isRemote && <LocalData />}
      <PrivacyLink />
      <RoleSwitch />
    </Screen>
  );
}

function Announcements() {
  const { dispatch } = useOPhase();
  const meId = useMeId();
  const [text, setText] = useState('');

  const post = async () => {
    if (!text.trim()) return;
    if (await dispatch({ type: 'addAnnouncement', text, authorId: meId })) setText('');
  };

  return (
    <>
      <ThemedText type="smallBold">Ankündigungen</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        Was du hier postest, sehen alle Erstis unter „News“.
      </ThemedText>
      <Row>
        <Field placeholder="Neue Ankündigung…" value={text} onChangeText={setText} multiline />
      </Row>
      <Row>
        <Button label="Posten" onPress={post} disabled={!text.trim()} />
      </Row>
      <AnnouncementList editable />
    </>
  );
}

function Team() {
  const { state, dispatch } = useOPhase();
  const meId = useMeId();
  const [name, setName] = useState('');

  const add = () => {
    if (!name.trim()) return;
    dispatch({ type: 'addTutor', name });
    setName('');
  };

  return (
    <>
      <ThemedText type="smallBold">Team</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {isRemote
          ? 'Neue Tutor:innen erstellen ein Konto in der App; eine Admin-Person setzt im PocketBase-Dashboard ihre Rolle auf „tutor“.'
          : 'Tippe auf „Das bin ich“, damit unter Aufgaben „Meine“ funktioniert.'}
      </ThemedText>
      {state.tutors.map((tutor) => {
        const leads = state.events.filter((e) => e.leadIds.includes(tutor.id)).length;
        const open = state.tasks.filter((t) => !t.done && t.assigneeIds.includes(tutor.id)).length;
        const isMe = meId === tutor.id;
        return (
          <Card key={tutor.id}>
            <View style={styles.header}>
              <View style={styles.body}>
                <ThemedText>
                  {tutor.name}
                  {isRemote && isMe ? ' (du)' : ''}
                </ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  {leads} Programmpunkt{leads === 1 ? '' : 'e'} · {open} offene Aufgabe{open === 1 ? '' : 'n'}
                </ThemedText>
              </View>
              {!isRemote && (
                <Chip
                  label={isMe ? 'Das bin ich ✓' : 'Das bin ich'}
                  selected={isMe}
                  onPress={() => dispatch({ type: 'setMe', tutorId: isMe ? undefined : tutor.id })}
                />
              )}
            </View>
          </Card>
        );
      })}
      {!isRemote && (
        <Row>
          <Field placeholder="Name der Tutor:in" value={name} onChangeText={setName} onSubmitEditing={add} />
          <Button label="Hinzufügen" onPress={add} disabled={!name.trim()} />
        </Row>
      )}
    </>
  );
}

function LocalData() {
  const { dispatch } = useOPhase();
  const [confirmReset, setConfirmReset] = useState(false);
  return (
    <>
      <ThemedText type="small" themeColor="textSecondary">
        Demo-Modus: Alles wird nur auf diesem Gerät gespeichert, weil kein Server eingerichtet ist.
      </ThemedText>
      <Row>
        {confirmReset ? (
          <>
            <Button
              label="Ja, alles zurücksetzen"
              variant="danger"
              onPress={() => {
                dispatch({ type: 'reset' });
                setConfirmReset(false);
              }}
            />
            <Button label="Abbrechen" variant="secondary" onPress={() => setConfirmReset(false)} />
          </>
        ) : (
          <Button label="Auf Startdaten zurücksetzen" variant="secondary" onPress={() => setConfirmReset(true)} />
        )}
      </Row>
    </>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  body: { flex: 1 },
});
