import { router } from 'expo-router';
import { useState } from 'react';

import { ThemedText } from '@/components/themed-text';
import { Button, Card, Field, Row, Screen } from '@/components/ui';
import { formatEuro, parseEuro, useIsOfferAdmin, useOPhase } from '@/store/ophase-store';

export default function TicketsScreen() {
  const { state, dispatch } = useOPhase();
  const isOfferAdmin = useIsOfferAdmin();
  const [title, setTitle] = useState('');
  const [price, setPrice] = useState('');
  const priceCents = parseEuro(price);
  const canAdd = !!title.trim() && priceCents !== undefined;

  const add = async () => {
    if (!canAdd) return;
    if (await dispatch({ type: 'addOffer', offer: { title: title.trim(), priceCents: priceCents! } })) {
      setTitle('');
      setPrice('');
    }
  };

  const totalCash = state.tickets
    .filter((t) => t.paid)
    .reduce((sum, t) => sum + (state.ticketOffers.find((o) => o.id === t.offerId)?.priceCents ?? 0), 0);

  return (
    <Screen title="Tickets">
      <ThemedText type="small" themeColor="textSecondary">
        Bezahlt wird bar bei euch. Tragt hier ein, wer bezahlt hat. Insgesamt eingesammelt: {formatEuro(totalCash)}
      </ThemedText>

      {state.ticketOffers.map((offer) => {
        const tickets = state.tickets.filter((t) => t.offerId === offer.id);
        const paid = tickets.filter((t) => t.paid).length;
        return (
          <Card key={offer.id} onPress={() => router.push({ pathname: '/offer/[id]', params: { id: offer.id } })}>
            <ThemedText>{offer.title}</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {offer.priceCents ? formatEuro(offer.priceCents) : 'Preis noch nicht festgelegt'} · {paid} bezahlt
              {tickets.length > paid ? ` · ${tickets.length - paid} offen` : ''}
              {offer.capacity ? ` · ${tickets.length}/${offer.capacity} Plätze` : ''}
            </ThemedText>
          </Card>
        );
      })}

      {isOfferAdmin ? (
        <>
          <ThemedText type="smallBold">Neues Ticket-Angebot</ThemedText>
          <Row>
            <Field placeholder="z. B. Kneipentour-Shirt" value={title} onChangeText={setTitle} />
          </Row>
          <Row>
            <Field placeholder="Preis in €" value={price} onChangeText={setPrice} inputMode="decimal" />
            <Button label="Anlegen" onPress={add} disabled={!canAdd} />
          </Row>
        </>
      ) : (
        <ThemedText type="small" themeColor="textSecondary">
          Neue Ticket-Angebote und Preise legen Admins fest.
        </ThemedText>
      )}
    </Screen>
  );
}
