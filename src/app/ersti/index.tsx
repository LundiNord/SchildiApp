import { useState } from 'react';

import { LinkText } from '@/components/links';
import { ThemedText } from '@/components/themed-text';
import { Card, Chip, Row, Screen } from '@/components/ui';
import { DAY_NAMES, type DayIndex } from '@/data/types';
import { eventsForDay, useOPhase } from '@/store/ophase-store';

export default function ErstiPlanScreen() {
  const { state } = useOPhase();
  const [day, setDay] = useState<DayIndex>(0);
  const events = eventsForDay(state.events, day);

  return (
    <Screen title="Deine O-Phase">
      <ThemedText type="small" themeColor="textSecondary">
        Alles ist freiwillig, eine Anmeldung brauchst du nicht. Komm einfach vorbei.
      </ThemedText>
      <Row>
        {DAY_NAMES.map((name, i) => (
          <Chip key={name} label={name.slice(0, 2)} selected={i === day} onPress={() => setDay(i as DayIndex)} />
        ))}
      </Row>
      <ThemedText type="smallBold">{DAY_NAMES[day]}</ThemedText>

      {events.length === 0 && <ThemedText themeColor="textSecondary">An diesem Tag ist nichts geplant.</ThemedText>}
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
          {event.mapUrl && <LinkText url={event.mapUrl} label="Auf der Karte zeigen" />}
        </Card>
      ))}
    </Screen>
  );
}
