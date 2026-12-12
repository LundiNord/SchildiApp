import { useState } from 'react';

import { LinkText } from '@/components/links';
import { LiveBanner } from '@/components/live-banner';
import { ThemedText } from '@/components/themed-text';
import { Card, Chip, Row, Screen } from '@/components/ui';
import { Accent } from '@/constants/theme';
import type { DayIndex, OEvent } from '@/data/types';
import { useT } from '@/i18n';
import { eventsForDay, eventTicketStatus, formatEuro, todayDayIndex, useOPhase } from '@/store/ophase-store';

export default function ErstiPlanScreen() {
  const { state, auth } = useOPhase();
  const t = useT();
  const [day, setDay] = useState<DayIndex>(todayDayIndex);
  const events = eventsForDay(state.events, day);

  return (
    <Screen title={t.plan.erstiTitle}>
      <LiveBanner />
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
          <EventTickets event={event} userId={auth?.role === 'ersti' ? auth.id : undefined} />
          {event.mapUrl && <LinkText url={event.mapUrl} label={t.plan.showOnMap} />}
        </Card>
      ))}
    </Screen>
  );
}

/** Whether this Ersti has paid for the event's tickets, or what they cost. */
function EventTickets({ event, userId }: { event: OEvent; userId?: string }) {
  const { state } = useOPhase();
  const t = useT();
  const entries = eventTicketStatus(event.id, state.ticketOffers, state.tickets, userId);
  return entries.map(({ offer, ticket }) => {
    // "Cocktailabend mit Alkohol · …"; just the status when the offer is named like the event
    const prefix = offer.title.trim() === event.title.trim() ? '' : `${offer.title} · `;
    const price = offer.priceCents ? formatEuro(offer.priceCents) : t.erstiTickets.priceTbd;
    if (ticket?.paid) {
      return (
        <ThemedText key={offer.id} type="smallBold" style={{ color: Accent }}>
          {prefix}
          {t.plan.ticketPaid}
        </ThemedText>
      );
    }
    return (
      <ThemedText key={offer.id} type="small" themeColor="textSecondary">
        {prefix}
        {userId ? t.plan.ticketOpen(price) : t.plan.ticketPrice(price)}
      </ThemedText>
    );
  });
}
