import { useState } from 'react';

import { TaskItem } from '@/components/task-item';
import { ThemedText } from '@/components/themed-text';
import { Button, Chip, Field, Row, Screen } from '@/components/ui';
import { useT } from '@/i18n';
import { useOPhase, useMeId } from '@/store/ophase-store';

type Filter = 'open' | 'mine' | 'unassigned' | 'done';

const FILTERS: Filter[] = ['open', 'mine', 'unassigned', 'done'];

export default function TasksScreen() {
  const { state, dispatch } = useOPhase();
  const meId = useMeId();
  const [filter, setFilter] = useState<Filter>('open');
  const [title, setTitle] = useState('');
  const t = useT();

  const tasks = state.tasks.filter((task) => {
    switch (filter) {
      case 'open':
        return !task.done;
      case 'mine':
        return !task.done && !!meId && task.assigneeIds.includes(meId);
      case 'unassigned':
        return !task.done && task.assigneeIds.length === 0;
      case 'done':
        return task.done;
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
    <Screen title={t.tabs.tasks}>
      <Row>
        {FILTERS.map((f) => (
          <Chip key={f} label={t.tasks.filters[f]} selected={filter === f} onPress={() => setFilter(f)} />
        ))}
      </Row>
      <Row>
        <Field placeholder={t.event.newTask} value={title} onChangeText={setTitle} onSubmitEditing={add} />
        <Button label={t.common.add} onPress={add} disabled={!title.trim()} />
      </Row>

      {tasks.length === 0 && (
        <ThemedText themeColor="textSecondary">{t.tasks.nothing}</ThemedText>
      )}
      {tasks.map((task) => (
        <TaskItem key={task.id} task={task} />
      ))}
    </Screen>
  );
}
