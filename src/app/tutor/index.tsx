import { router } from 'expo-router';
import { useState } from 'react';

import { ThemedText } from '@/components/themed-text';
import { Card, Chip, Row, Screen } from '@/components/ui';
import { DAY_NAMES, type DayIndex } from '@/data/types';
import { eventsForDay, todayDayIndex, useOPhase, useTutorNames } from '@/store/ophase-store';

export default function WeekPlanScreen() {
  const { state } = useOPhase();
  const names = useTutorNames();
  const [day, setDay] = useState<DayIndex>(todayDayIndex);
  const events = eventsForDay(state.events, day);

  return (
    <Screen title="Wochenplan">
      <Row>
        {DAY_NAMES.map((name, i) => (
          <Chip key={name} label={name.slice(0, 2)} selected={i === day} onPress={() => setDay(i as DayIndex)} />
        ))}
      </Row>
      <ThemedText type="smallBold">{DAY_NAMES[day]}</ThemedText>

      {events.map((event) => {
        const open = state.tasks.filter((t) => t.eventId === event.id && !t.done).length;
        const leads = event.leadIds.map((id) => names.get(id)).filter(Boolean);
        return (
          <Card key={event.id} onPress={() => router.push({ pathname: '/event/[id]', params: { id: event.id } })}>
            <ThemedText type="smallBold" themeColor="textSecondary">
              {event.start ? `${event.start}${event.end ? `–${event.end}` : ''}` : 'Zeit offen'}
            </ThemedText>
            <ThemedText>{event.title}</ThemedText>
            {event.location && (
              <ThemedText type="small" themeColor="textSecondary">
                {event.location}
              </ThemedText>
            )}
            <ThemedText type="small" themeColor={leads.length ? 'text' : 'textSecondary'}>
              {leads.length ? `Leitung: ${leads.join(', ')}` : 'Noch keine Leitung'}
              {open ? ` · ${open} offene Aufgabe${open === 1 ? '' : 'n'}` : ''}
            </ThemedText>
          </Card>
        );
      })}

      <Card onPress={() => router.push({ pathname: '/event/[id]', params: { id: 'new', day: String(day) } })}>
        <ThemedText type="linkPrimary">+ Programmpunkt hinzufügen</ThemedText>
      </Card>
    </Screen>
  );
}
