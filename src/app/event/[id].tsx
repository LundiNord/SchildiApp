import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { TaskItem } from '@/components/task-item';
import { ThemedText } from '@/components/themed-text';
import { Button, Chip, Field, Row, Screen } from '@/components/ui';
import { DAY_NAMES, type DayIndex, type OEvent } from '@/data/types';
import { useOPhase } from '@/store/ophase-store';

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export default function EventScreen() {
  const { id, day } = useLocalSearchParams<{ id: string; day?: string }>();
  const { state, ready } = useOPhase();
  const isNew = id === 'new';
  const event = isNew ? undefined : state.events.find((e) => e.id === id);

  if (!ready) return null;

  if (!isNew && !event) {
    return (
      <Screen title="Nicht gefunden" inTabs={false}>
        <ThemedText>Diesen Programmpunkt gibt es nicht mehr.</ThemedText>
        <Row>
          <Button label="Zurück" variant="secondary" onPress={() => router.back()} />
        </Row>
      </Screen>
    );
  }

  return <EventEditor key={id} event={event} initialDay={(Number(day) || 0) as DayIndex} />;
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

  const tasks = event ? state.tasks.filter((t) => t.eventId === event.id) : [];

  return (
    <Screen title={event ? event.title : 'Neuer Programmpunkt'} inTabs={false}>
      <Stack.Screen options={{ title: event?.title ?? 'Neuer Programmpunkt' }} />

      <ThemedText type="smallBold">Tag</ThemedText>
      <Row>
        {DAY_NAMES.map((name, i) => (
          <Chip key={name} label={name.slice(0, 2)} selected={eventDay === i} onPress={() => setEventDay(i as DayIndex)} />
        ))}
      </Row>
      <Row>
        <Field placeholder="Titel" value={title} onChangeText={setTitle} />
      </Row>
      <Row>
        <Field placeholder="Beginn (HH:MM)" value={start} onChangeText={setStart} inputMode="numeric" />
        <Field placeholder="Ende (HH:MM)" value={end} onChangeText={setEnd} inputMode="numeric" />
      </Row>
      {!timesValid && <ThemedText type="small">Zeiten bitte als HH:MM, z. B. 18:00.</ThemedText>}
      <Row>
        <Field placeholder="Ort" value={location} onChangeText={setLocation} />
      </Row>
      <Row>
        <Field placeholder="Notizen" value={notes} onChangeText={setNotes} multiline />
      </Row>
      <Row>
        <Button label="Speichern" onPress={save} disabled={!canSave} />
        {event && (
          <Button
            label="Löschen"
            variant="danger"
            onPress={() => {
              dispatch({ type: 'removeEvent', eventId: event.id });
              router.back();
            }}
          />
        )}
      </Row>

      {event && (
        <>
          <ThemedText type="smallBold">Leitung</ThemedText>
          <Row>
            {state.tutors.map((t) => (
              <Chip
                key={t.id}
                label={t.name}
                selected={event.leadIds.includes(t.id)}
                onPress={() => dispatch({ type: 'toggleLead', eventId: event.id, tutorId: t.id })}
              />
            ))}
          </Row>

          <ThemedText type="smallBold">Aufgaben</ThemedText>
          {tasks.map((task) => (
            <TaskItem key={task.id} task={task} showEvent={false} />
          ))}
          <Row>
            <Field placeholder="Neue Aufgabe…" value={taskTitle} onChangeText={setTaskTitle} />
            <Button
              label="Hinzufügen"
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
