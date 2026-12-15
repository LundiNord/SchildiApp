import { LoginPrompt } from '@/components/account-box';
import { ThemedText } from '@/components/themed-text';
import { Card, Screen } from '@/components/ui';
import { UserQrCode } from '@/components/user-qr';
import { useT } from '@/i18n';
import { formatEuro, paidAmount, useOPhase } from '@/store/ophase-store';

export default function ErstiTicketsScreen() {
  const { state, auth } = useOPhase();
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
      {mine.length === 0 && (
        <ThemedText themeColor="textSecondary">{t.erstiTickets.none}</ThemedText>
      )}
      {mine.map((ticket) => {
        const offer = state.ticketOffers.find((o) => o.id === ticket.offerId);
        // Paid: what was paid then; reserved: the current price
        const price = ticket.paid ? paidAmount(ticket, offer) : (offer?.priceCents ?? 0);
        return (
          <Card key={ticket.id}>
            <ThemedText>{offer?.title ?? t.erstiTickets.ticket}</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {t.erstiTickets.code(ticket.code)}
              {price ? ` · ${formatEuro(price)}` : ''}
            </ThemedText>
            <ThemedText type="smallBold">
              {ticket.paid ? t.erstiTickets.paid : t.erstiTickets.reserved}
              {ticket.checkedIn ? ` · ${t.erstiTickets.checkedIn}` : ''}
            </ThemedText>
          </Card>
        );
      })}

      <Offers />
    </Screen>
  );
}

function Offers() {
  const { state } = useOPhase();
  const t = useT();
  if (state.ticketOffers.length === 0) return null;
  return (
    <>
      <ThemedText type="smallBold">{t.erstiTickets.offers}</ThemedText>
      {state.ticketOffers.map((o) => (
        <Card key={o.id}>
          <ThemedText>{o.title}</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {o.priceCents ? formatEuro(o.priceCents) : t.erstiTickets.priceTbd}
          </ThemedText>
        </Card>
      ))}
    </>
  );
}
