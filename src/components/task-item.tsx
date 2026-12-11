import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button, Card, Checkbox, Chip, Row } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import type { Task } from '@/data/types';
import { useOPhase, useTutorNames } from '@/store/ophase-store';

export function TaskItem({ task, showEvent = true }: { task: Task; showEvent?: boolean }) {
  const { state, dispatch } = useOPhase();
  const names = useTutorNames();
  const [open, setOpen] = useState(false);
  const event = task.eventId ? state.events.find((e) => e.id === task.eventId) : undefined;
  const assignees = task.assigneeIds.map((id) => names.get(id)).filter(Boolean);

  return (
    <Card>
      <View style={styles.header}>
        <Checkbox checked={task.done} onPress={() => dispatch({ type: 'toggleTask', taskId: task.id })} />
        <Pressable style={styles.body} onPress={() => setOpen((o) => !o)}>
          <ThemedText style={task.done ? styles.done : undefined}>{task.title}</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {[showEvent && event?.title, assignees.length ? assignees.join(', ') : 'Noch niemand zugeteilt']
              .filter(Boolean)
              .join(' · ')}
          </ThemedText>
        </Pressable>
      </View>
      {open && (
        <>
          <ThemedText type="smallBold">Wer kümmert sich?</ThemedText>
          <Row>
            {state.tutors.map((t) => (
              <Chip
                key={t.id}
                label={t.name}
                selected={task.assigneeIds.includes(t.id)}
                onPress={() => dispatch({ type: 'toggleAssignee', taskId: task.id, tutorId: t.id })}
              />
            ))}
          </Row>
          <Row>
            <Button
              label="Aufgabe löschen"
              variant="danger"
              onPress={() => dispatch({ type: 'removeTask', taskId: task.id })}
            />
          </Row>
        </>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', gap: Spacing.three, alignItems: 'flex-start' },
  body: { flex: 1 },
  done: { textDecorationLine: 'line-through', opacity: 0.6 },
});
