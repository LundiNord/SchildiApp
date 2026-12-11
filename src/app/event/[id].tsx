import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { ConfirmDialog } from '@/components/confirm-dialog';
import { TaskItem } from '@/components/task-item';
import { ThemedText } from '@/components/themed-text';
import { Button, Chip, Field, Row, Screen } from '@/components/ui';
import type { DayIndex, OEvent } from '@/data/types';
import { useT } from '@/i18n';
import { useOPhase } from '@/store/ophase-store';

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export default function EventScreen() {
  const { id, day } = useLocalSearchParams<{ id: string; day?: string }>();
  const { state, ready } = useOPhase();
  const t = useT();
  const isNew = id === 'new';
  const event = isNew ? undefined : state.events.find((e) => e.id === id);

  if (!ready) return null;

  if (!isNew && !event) {
    return (
      <Screen title={t.event.notFoundTitle} inTabs={false}>
        <ThemedText>{t.event.notFound}</ThemedText>
        <Row>
          <Button label={t.common.back} variant="secondary" onPress={() => router.back()} />
        </Row>
      </Screen>
    );
  }

  // Days outside the week (from an old or hand-made link) fall back to Monday
  const dayIndex = Number(day);
  const initialDay = (Number.isInteger(dayIndex) && dayIndex >= 0 && dayIndex <= 5 ? dayIndex : 0) as DayIndex;
  return <EventEditor key={id} event={event} initialDay={initialDay} />;
}

function EventEditor({ event, initialDay }: { event?: OEvent; initialDay: DayIndex }) {
  const { state, dispatch } = useOPhase();
  const [title, setTitle] = useState(event?.title ?? '');
  const [eventDay, setEventDay] = useState<DayIndex>(event?.day ?? initialDay);
  const [start, setStart] = useState(event?.start ?? '');
  const [end, setEnd] = useState(event?.end ?? '');
  const [location, setLocation] = useState(event?.location ?? '');
  const [notes, setNotes] = useState(event?.notes ?? '');
  const [taskTitle, setTaskTitle] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const t = useT();

  const timesValid = (!start || TIME.test(start)) && (!end || TIME.test(end));
  const canSave = !!title.trim() && timesValid;

  const save = async () => {
    if (!canSave) return;
    const fields = {
      title: title.trim(),
      day: eventDay,
      start: start || undefined,
      end: end || undefined,
      location: location.trim() || undefined,
      notes: notes.trim() || undefined,
    };
    const ok = event
      ? await dispatch({ type: 'updateEvent', eventId: event.id, patch: fields })
      : await dispatch({ type: 'addEvent', event: fields });
    if (ok) router.back();
  };

  const tasks = event ? state.tasks.filter((task) => task.eventId === event.id) : [];

  return (
    <Screen title={event ? event.title : t.event.new} inTabs={false}>
      <Stack.Screen options={{ title: event?.title ?? t.event.new }} />

      <ThemedText type="smallBold">{t.event.day}</ThemedText>
      <Row>
        {t.days.map((name, i) => (
          <Chip key={name} label={name.slice(0, 2)} selected={eventDay === i} onPress={() => setEventDay(i as DayIndex)} />
        ))}
      </Row>
      <Row>
        <Field placeholder={t.event.titleField} value={title} onChangeText={setTitle} />
      </Row>
      <Row>
        <Field placeholder={t.event.start} value={start} onChangeText={setStart} inputMode="numeric" />
        <Field placeholder={t.event.end} value={end} onChangeText={setEnd} inputMode="numeric" />
      </Row>
      {!timesValid && <ThemedText type="small">{t.event.timeFormat}</ThemedText>}
      <Row>
        <Field placeholder={t.event.location} value={location} onChangeText={setLocation} />
      </Row>
      <Row>
        <Field placeholder={t.event.notes} value={notes} onChangeText={setNotes} multiline />
      </Row>
      <Row>
        <Button label={t.common.save} onPress={save} disabled={!canSave} />
        {event && (
          <Button label={t.common.delete} variant="danger" onPress={() => setConfirmDelete(true)} />
        )}
      </Row>
      {event && (
        <ConfirmDialog
          visible={confirmDelete}
          title={t.event.deleteTitle}
          message={t.event.deleteMessage(event.title)}
          confirmLabel={t.common.delete}
          busy={deleting}
          onCancel={() => setConfirmDelete(false)}
          onConfirm={async () => {
            setDeleting(true);
            const ok = await dispatch({ type: 'removeEvent', eventId: event.id });
            setDeleting(false);
            setConfirmDelete(false);
            if (ok) router.back();
          }}
        />
      )}

      {event && (
        <>
          <ThemedText type="smallBold">{t.event.leads}</ThemedText>
          <Row>
            {state.tutors.map((tutor) => (
              <Chip
                key={tutor.id}
                label={tutor.name}
                selected={event.leadIds.includes(tutor.id)}
                onPress={() => dispatch({ type: 'toggleLead', eventId: event.id, tutorId: tutor.id })}
              />
            ))}
          </Row>

          <ThemedText type="smallBold">{t.tabs.tasks}</ThemedText>
          {tasks.map((task) => (
            <TaskItem key={task.id} task={task} showEvent={false} />
          ))}
          <Row>
            <Field placeholder={t.event.newTask} value={taskTitle} onChangeText={setTaskTitle} />
            <Button
              label={t.common.add}
              disabled={!taskTitle.trim()}
              onPress={async () => {
                if (await dispatch({ type: 'addTask', title: taskTitle, eventId: event.id })) setTaskTitle('');
              }}
            />
          </Row>
        </>
      )}
    </Screen>
  );
}
