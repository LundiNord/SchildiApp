import * as Linking from 'expo-linking';
import { useState } from 'react';

import { LoginPrompt } from '@/components/account-box';
import { ThemedText } from '@/components/themed-text';
import { Button, Card, Row, Screen } from '@/components/ui';
import { UserQrCode } from '@/components/user-qr';
import { paypalUrl } from '@/data/paypal';
import type { Ticket, TicketOffer } from '@/data/types';
import { localeTag, useT } from '@/i18n';
import { formatEuro, paidAmount, useOPhase, usePaypalLink } from '@/store/ophase-store';

export default function ErstiTicketsScreen() {
  const { state, auth } = useOPhase();
  const paypalLink = usePaypalLink();
  const t = useT();

  if (!auth) {
    return (
      <Screen title={t.tabs.tickets}>
        <LoginPrompt text={t.erstiTickets.loginPrompt} />
        <Offers />
      </Screen>
    );
  }

  const mine = state.tickets.filter((ticket) => ticket.userId === auth.id);

  return (
    <Screen title={t.tabs.tickets}>
      <Card>
        <ThemedText type="smallBold">{t.erstiTickets.yourQr}</ThemedText>
        <UserQrCode user={auth} />
      </Card>

      <ThemedText type="smallBold">{t.erstiTickets.yours}</ThemedText>
      {mine.length === 0 && <ThemedText themeColor="textSecondary">{t.erstiTickets.none}</ThemedText>}
      {mine.map((ticket) => {
        const offer = state.ticketOffers.find((o) => o.id === ticket.offerId);
        // Paid: what was paid then; reserved: the current price
        const price = ticket.paid ? paidAmount(ticket, offer) : (offer?.priceCents ?? 0);
        const waitingForPaypal = !ticket.paid && !!ticket.paypal;
        return (
          <Card key={ticket.id}>
            <ThemedText>{offer?.title ?? t.erstiTickets.ticket}</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {t.erstiTickets.code(ticket.code)}
              {price ? ` · ${formatEuro(price)}` : ''}
            </ThemedText>
            <ThemedText type="smallBold">
              {ticket.paid
                ? t.erstiTickets.paid
                : waitingForPaypal
                  ? t.erstiTickets.paypalWaiting
                  : t.erstiTickets.reserved}
              {ticket.checkedIn ? ` · ${t.erstiTickets.checkedIn}` : ''}
            </ThemedText>
            {waitingForPaypal && <PaypalSteps ticket={ticket} priceCents={price} link={paypalLink} />}
          </Card>
        );
      })}

      <Offers paypalLink={paypalLink} />
    </Screen>
  );
}

/** How to pay a PayPal reservation: amount, link and the code for the note; or cancel it. */
function PaypalSteps({ ticket, priceCents, link }: { ticket: Ticket; priceCents: number; link: string }) {
  const { dispatch } = useOPhase();
  const t = useT();
  return (
    <>
      <ThemedText type="small">{t.erstiTickets.paypalSteps(formatEuro(priceCents))}</ThemedText>
      <ThemedText type="smallBold" selectable>
        {t.erstiTickets.paypalNote(ticket.code)}
      </ThemedText>
      {!!ticket.paypalUntil && (
        <ThemedText type="small" themeColor="textSecondary">
          {t.erstiTickets.paypalUntil(
            new Date(ticket.paypalUntil).toLocaleTimeString(localeTag(), { hour: '2-digit', minute: '2-digit' }),
          )}
        </ThemedText>
      )}
      <Row>
        {!!link && (
          <Button label={t.erstiTickets.openPaypal} onPress={() => Linking.openURL(paypalUrl(link, priceCents))} />
        )}
        <Button
          label={t.erstiTickets.cancelPaypal}
          variant="secondary"
          onPress={() => dispatch({ type: 'removeTicket', ticketId: ticket.id })}
        />
      </Row>
    </>
  );
}

function Offers({ paypalLink = '' }: { paypalLink?: string }) {
  const { state } = useOPhase();
  const t = useT();
  if (state.ticketOffers.length === 0) return null;
  return (
    <>
      <ThemedText type="smallBold">{t.erstiTickets.offers}</ThemedText>
      {state.ticketOffers.map((o) => (
        <OfferCard key={o.id} offer={o} paypalLink={paypalLink} />
      ))}
    </>
  );
}

function OfferCard({ offer, paypalLink }: { offer: TicketOffer; paypalLink: string }) {
  const { state, auth, dispatch } = useOPhase();
  const t = useT();
  const [busy, setBusy] = useState(false);
  // PayPal only for logged-in accounts without a ticket for this offer yet, once it has a price
  const canPayPal =
    !!paypalLink &&
    !!auth &&
    offer.priceCents > 0 &&
    !state.tickets.some((ticket) => ticket.offerId === offer.id && ticket.userId === auth.id);
  return (
    <Card>
      <ThemedText>{offer.title}</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {offer.priceCents ? formatEuro(offer.priceCents) : t.erstiTickets.priceTbd}
      </ThemedText>
      {canPayPal && (
        <Row>
          <Button
            label={busy ? '…' : t.erstiTickets.payPaypal}
            disabled={busy}
            onPress={async () => {
              setBusy(true);
              await dispatch({
                type: 'requestPaypalTicket',
                offerId: offer.id,
              });
              setBusy(false);
            }}
          />
        </Row>
      )}
    </Card>
  );
}
