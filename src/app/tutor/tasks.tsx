import { useState } from 'react';

import { TaskItem } from '@/components/task-item';
import { ThemedText } from '@/components/themed-text';
import { Button, Chip, Field, Row, Screen } from '@/components/ui';
import { useOPhase, useMeId } from '@/store/ophase-store';

type Filter = 'open' | 'mine' | 'unassigned' | 'done';

const FILTERS: { key: Filter; label: string }[] = [
  { key: 'open', label: 'Offen' },
  { key: 'mine', label: 'Meine' },
  { key: 'unassigned', label: 'Ohne Zuständige' },
  { key: 'done', label: 'Erledigt' },
];

export default function TasksScreen() {
  const { state, dispatch } = useOPhase();
  const meId = useMeId();
  const [filter, setFilter] = useState<Filter>('open');
  const [title, setTitle] = useState('');

  const tasks = state.tasks.filter((t) => {
    switch (filter) {
      case 'open':
        return !t.done;
      case 'mine':
        return !t.done && !!meId && t.assigneeIds.includes(meId);
      case 'unassigned':
        return !t.done && t.assigneeIds.length === 0;
      case 'done':
        return t.done;
    }
  });

  const add = async () => {
    if (!title.trim()) return;
    const ok = await dispatch({
      type: 'addTask',
      title,
      assigneeIds: filter === 'mine' && meId ? [meId] : [],
    });
    if (ok) setTitle('');
  };

  return (
    <Screen title="Aufgaben">
      <Row>
        {FILTERS.map((f) => (
          <Chip key={f.key} label={f.label} selected={filter === f.key} onPress={() => setFilter(f.key)} />
        ))}
      </Row>
      <Row>
        <Field placeholder="Neue Aufgabe…" value={title} onChangeText={setTitle} onSubmitEditing={add} />
        <Button label="Hinzufügen" onPress={add} disabled={!title.trim()} />
      </Row>

      {filter === 'mine' && !meId && (
        <ThemedText themeColor="textSecondary">Wähle unter „Team“ aus, wer du bist.</ThemedText>
      )}
      {tasks.length === 0 && (filter !== 'mine' || meId) && (
        <ThemedText themeColor="textSecondary">Nichts zu tun hier. 🐢</ThemedText>
      )}
      {tasks.map((task) => (
        <TaskItem key={task.id} task={task} />
      ))}
    </Screen>
  );
}
