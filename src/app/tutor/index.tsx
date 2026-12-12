import { router } from 'expo-router';
import { useState } from 'react';

import { LiveBanner } from '@/components/live-banner';
import { ThemedText } from '@/components/themed-text';
import { Card, Chip, Row, Screen } from '@/components/ui';
import type { DayIndex } from '@/data/types';
import { useT } from '@/i18n';
import { eventsForDay, todayDayIndex, useOPhase, useTutorNames } from '@/store/ophase-store';

export default function WeekPlanScreen() {
  const { state } = useOPhase();
  const names = useTutorNames();
  const t = useT();
  const [day, setDay] = useState<DayIndex>(todayDayIndex);
  const events = eventsForDay(state.events, day);

  return (
    <Screen title={t.plan.tutorTitle}>
      <LiveBanner />
      <Row>
        {t.days.map((name, i) => (
          <Chip key={name} label={name.slice(0, 2)} selected={i === day} onPress={() => setDay(i as DayIndex)} />
        ))}
      </Row>
      <ThemedText type="smallBold">{t.days[day]}</ThemedText>

      {events.length === 0 && <ThemedText themeColor="textSecondary">{t.plan.nothingPlanned}</ThemedText>}
      {events.map((event) => {
        const open = state.tasks.filter((task) => task.eventId === event.id && !task.done).length;
        const leads = event.leadIds.map((id) => names.get(id)).filter(Boolean);
        return (
          <Card key={event.id} onPress={() => router.push({ pathname: '/event/[id]', params: { id: event.id } })}>
            <ThemedText type="smallBold" themeColor="textSecondary">
              {event.start ? `${event.start}${event.end ? `–${event.end}` : ''}` : t.plan.timeOpen}
            </ThemedText>
            <ThemedText>{event.title}</ThemedText>
            {event.location && (
              <ThemedText type="small" themeColor="textSecondary">
                {event.location}
              </ThemedText>
            )}
            <ThemedText type="small" themeColor={leads.length ? 'text' : 'textSecondary'}>
              {leads.length ? t.plan.leads(leads.join(', ')) : t.plan.noLeads}
              {open ? ` · ${t.plan.openTasks(open)}` : ''}
            </ThemedText>
          </Card>
        );
      })}

      <Card onPress={() => router.push({ pathname: '/event/[id]', params: { id: 'new', day: String(day) } })}>
        <ThemedText type="linkPrimary">{t.plan.addEvent}</ThemedText>
      </Card>
    </Screen>
  );
}
