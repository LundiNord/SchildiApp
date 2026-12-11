import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AccountBox } from '@/components/account-box';
import { AnnouncementList } from '@/components/announcement-list';
import { PrivacyLink } from '@/components/privacy-link';
import { ThemedText } from '@/components/themed-text';
import { Button, Card, Field, Row, Screen } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useIsAdmin, useMeId, useOPhase } from '@/store/ophase-store';

export default function MoreScreen() {
  return (
    <Screen title="Mehr">
      <AccountBox />
      <AdminLink />
      <Announcements />
      <Team />
      <PrivacyLink />
    </Screen>
  );
}

/** Admins manage accounts and see the Erstis' planning answers. */
function AdminLink() {
  const isAdmin = useIsAdmin();
  const { state } = useOPhase();
  if (!isAdmin) return null;
  return (
    <Card onPress={() => router.push('/admin/users')}>
      <ThemedText type="smallBold">Konten & Statistik</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {state.tutors.length} Tutor:innen und Admins, {state.erstis.length} Erstis · Angaben, Tickets und Bargeld
      </ThemedText>
    </Card>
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
  const { state } = useOPhase();
  const meId = useMeId();

  return (
    <>
      <ThemedText type="smallBold">Team</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        Neue Tutor:innen erstellen ein Konto in der App mit dem Tutor-Aktivierungscode.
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
                  {isMe ? ' (du)' : ''}
                </ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  {leads} Programmpunkt{leads === 1 ? '' : 'e'} · {open} offene Aufgabe{open === 1 ? '' : 'n'}
                </ThemedText>
              </View>
            </View>
          </Card>
        );
      })}
    </>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  body: { flex: 1 },
});
