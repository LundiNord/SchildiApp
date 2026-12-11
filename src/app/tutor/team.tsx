import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { RoleSwitch } from '@/components/role-switch';
import { ThemedText } from '@/components/themed-text';
import { Button, Card, Chip, Field, Row, Screen } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useOPhase } from '@/store/ophase-store';

export default function TeamScreen() {
  const { state, dispatch } = useOPhase();
  const [name, setName] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);

  const add = () => {
    if (!name.trim()) return;
    dispatch({ type: 'addTutor', name });
    setName('');
  };

  return (
    <Screen title="Team">
      <ThemedText type="small" themeColor="textSecondary">
        Tippe auf „Das bin ich“, damit unter Aufgaben „Meine“ funktioniert.
      </ThemedText>

      {state.tutors.map((tutor) => {
        const leads = state.events.filter((e) => e.leadIds.includes(tutor.id)).length;
        const open = state.tasks.filter((t) => !t.done && t.assigneeIds.includes(tutor.id)).length;
        const isMe = state.meId === tutor.id;
        return (
          <Card key={tutor.id}>
            <View style={styles.header}>
              <View style={styles.body}>
                <ThemedText>{tutor.name}</ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  {leads} Programmpunkt{leads === 1 ? '' : 'e'} · {open} offene Aufgabe{open === 1 ? '' : 'n'}
                </ThemedText>
              </View>
              <Chip
                label={isMe ? 'Das bin ich ✓' : 'Das bin ich'}
                selected={isMe}
                onPress={() => dispatch({ type: 'setMe', tutorId: isMe ? undefined : tutor.id })}
              />
            </View>
          </Card>
        );
      })}

      <Row>
        <Field placeholder="Name der Tutor:in" value={name} onChangeText={setName} onSubmitEditing={add} />
        <Button label="Hinzufügen" onPress={add} disabled={!name.trim()} />
      </Row>

      <ThemedText type="smallBold">Daten</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        Alles wird bisher nur auf diesem Gerät gespeichert.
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
      <RoleSwitch />
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  body: { flex: 1 },
});
