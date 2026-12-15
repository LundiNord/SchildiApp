import { router } from 'expo-router';
import { useState } from 'react';

import { ThemedText } from '@/components/themed-text';
import { Button, Card, Chip, Field, Row, Screen } from '@/components/ui';
import { useT } from '@/i18n';
import { formatEuro, paidAmount, parseEuro, useIsAdmin, useOPhase } from '@/store/ophase-store';

export default function TicketsScreen() {
  const { state, dispatch } = useOPhase();
  const isOfferAdmin = useIsAdmin();
  const [title, setTitle] = useState('');
  const [price, setPrice] = useState('');
  const t = useT();
  const priceCents = parseEuro(price);
  const canAdd = !!title.trim() && priceCents !== undefined;

  const add = async () => {
    if (!canAdd) return;
    if (await dispatch({ type: 'addOffer', offer: { title: title.trim(), priceCents: priceCents! } })) {
      setTitle('');
      setPrice('');
    }
  };

  const totalCash = state.tickets.reduce(
    (sum, ticket) => sum + paidAmount(ticket, state.ticketOffers.find((o) => o.id === ticket.offerId)),
    0,
  );

  return (
    <Screen title={t.tabs.tickets}>
      <ThemedText type="small" themeColor="textSecondary">
        {t.tutorTickets.hint(formatEuro(totalCash))}
      </ThemedText>

      {state.ticketOffers.length > 0 && (
        <Card>
          <ThemedText type="smallBold">{t.tutorTickets.checkTitle}</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {t.tutorTickets.checkHint}
          </ThemedText>
          <Row>
            {state.ticketOffers.map((offer) => (
              <Chip
                key={offer.id}
                label={offer.title}
                onPress={() => router.push({ pathname: '/ticket-check', params: { offerId: offer.id } })}
              />
            ))}
          </Row>
        </Card>
      )}

      {state.ticketOffers.map((offer) => {
        const tickets = state.tickets.filter((ticket) => ticket.offerId === offer.id);
        const paid = tickets.filter((ticket) => ticket.paid).length;
        const paypalOpen = tickets.filter((ticket) => !ticket.paid && ticket.paypal).length;
        return (
          <Card key={offer.id} onPress={() => router.push({ pathname: '/offer/[id]', params: { id: offer.id } })}>
            <ThemedText>{offer.title}</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {offer.priceCents ? formatEuro(offer.priceCents) : t.tutorTickets.noPrice} · {t.tutorTickets.paidCount(paid)}
              {tickets.length > paid ? ` · ${t.tutorTickets.openCount(tickets.length - paid)}` : ''}
              {offer.capacity ? ` · ${t.tutorTickets.places(tickets.length, offer.capacity)}` : ''}
              {paypalOpen ? ` · ${t.tutorTickets.paypalCount(paypalOpen)}` : ''}
            </ThemedText>
          </Card>
        );
      })}

      {isOfferAdmin ? (
        <>
          <ThemedText type="smallBold">{t.tutorTickets.newOffer}</ThemedText>
          <Row>
            <Field placeholder={t.tutorTickets.offerPlaceholder} value={title} onChangeText={setTitle} />
          </Row>
          <Row>
            <Field placeholder={t.tutorTickets.price} value={price} onChangeText={setPrice} inputMode="decimal" />
            <Button label={t.tutorTickets.create} onPress={add} disabled={!canAdd} />
          </Row>
        </>
      ) : (
        <ThemedText type="small" themeColor="textSecondary">
          {t.tutorTickets.adminsOnly}
        </ThemedText>
      )}
    </Screen>
  );
}
