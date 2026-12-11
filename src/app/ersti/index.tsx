import { useState } from 'react';

import { LinkText } from '@/components/links';
import { ThemedText } from '@/components/themed-text';
import { Card, Chip, Row, Screen } from '@/components/ui';
import type { DayIndex } from '@/data/types';
import { useT } from '@/i18n';
import { eventsForDay, todayDayIndex, useOPhase } from '@/store/ophase-store';

export default function ErstiPlanScreen() {
  const { state } = useOPhase();
  const t = useT();
  const [day, setDay] = useState<DayIndex>(todayDayIndex);
  const events = eventsForDay(state.events, day);

  return (
    <Screen title={t.plan.erstiTitle}>
      <Row>
        {t.days.map((name, i) => (
          <Chip key={name} label={name.slice(0, 2)} selected={i === day} onPress={() => setDay(i as DayIndex)} />
        ))}
      </Row>
      <ThemedText type="smallBold">{t.days[day]}</ThemedText>

      {events.length === 0 && <ThemedText themeColor="textSecondary">{t.plan.nothingPlanned}</ThemedText>}
      {events.map((event) => (
        <Card key={event.id}>
          {event.start && (
            <ThemedText type="smallBold" themeColor="textSecondary">
              {event.start}
              {event.end ? `–${event.end}` : ''}
            </ThemedText>
          )}
          <ThemedText>{event.title}</ThemedText>
          {event.location && (
            <ThemedText type="small" themeColor="textSecondary">
              {event.location}
            </ThemedText>
          )}
          {event.notes && <ThemedText type="small">{event.notes}</ThemedText>}
          {event.mapUrl && <LinkText url={event.mapUrl} label={t.plan.showOnMap} />}
        </Card>
      ))}
    </Screen>
  );
}
