import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button, Card, Checkbox, Chip, Row } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useT } from '@/i18n';
import type { Task } from '@/data/types';
import { useOPhase, useTutorNames } from '@/store/ophase-store';

export function TaskItem({ task, showEvent = true }: { task: Task; showEvent?: boolean }) {
  const { state, dispatch } = useOPhase();
  const names = useTutorNames();
  const [open, setOpen] = useState(false);
  const t = useT();
  const event = task.eventId ? state.events.find((e) => e.id === task.eventId) : undefined;
  const assignees = task.assigneeIds.map((id) => names.get(id)).filter(Boolean);

  return (
    <Card>
      <View style={styles.header}>
        <Checkbox checked={task.done} onPress={() => dispatch({ type: 'toggleTask', taskId: task.id })} />
        <Pressable style={styles.body} onPress={() => setOpen((o) => !o)}>
          <ThemedText style={task.done ? styles.done : undefined}>{task.title}</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {[showEvent && event?.title, assignees.length ? assignees.join(', ') : t.tasks.nobodyAssigned]
              .filter(Boolean)
              .join(' · ')}
          </ThemedText>
        </Pressable>
      </View>
      {open && (
        <>
          <ThemedText type="smallBold">{t.tasks.whoCares}</ThemedText>
          <Row>
            {state.tutors.map((tutor) => (
              <Chip
                key={tutor.id}
                label={tutor.name}
                selected={task.assigneeIds.includes(tutor.id)}
                onPress={() => dispatch({ type: 'toggleAssignee', taskId: task.id, tutorId: tutor.id })}
              />
            ))}
          </Row>
          <Row>
            <Button
              label={t.tasks.delete}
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
