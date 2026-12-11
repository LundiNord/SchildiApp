import { LoginPrompt } from '@/components/account-box';
import { ThemedText } from '@/components/themed-text';
import { Card, Screen } from '@/components/ui';
import { UserQrCode } from '@/components/user-qr';
import { formatEuro, useOPhase } from '@/store/ophase-store';

export default function ErstiTicketsScreen() {
  const { state, auth } = useOPhase();

  if (!auth) {
    return (
      <Screen title="Tickets">
        <LoginPrompt text="Melde dich an, damit du deine Tickets hier siehst." />
        <Offers />
      </Screen>
    );
  }

  const mine = state.tickets.filter((t) => t.userId === auth.id);

  return (
    <Screen title="Tickets">
      <Card>
        <ThemedText type="smallBold">Dein QR-Code</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          Zeig ihn beim Bezahlen und beim Einlass. Die Tutor:innen scannen ihn und tragen dein Ticket ein.
        </ThemedText>
        <UserQrCode user={auth} />
      </Card>

      <ThemedText type="smallBold">Deine Tickets</ThemedText>
      {mine.length === 0 && (
        <ThemedText themeColor="textSecondary">Noch keine. Bezahlen kannst du bar bei den Tutor:innen.</ThemedText>
      )}
      {mine.map((t) => {
        const offer = state.ticketOffers.find((o) => o.id === t.offerId);
        return (
          <Card key={t.id}>
            <ThemedText>{offer?.title ?? 'Ticket'}</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              Code {t.code}
              {offer?.priceCents ? ` · ${formatEuro(offer.priceCents)}` : ''}
            </ThemedText>
            <ThemedText type="smallBold">
              {t.paid ? '✓ Bezahlt' : 'Reserviert, noch nicht bezahlt'}
              {t.checkedIn ? ' · eingelassen' : ''}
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
  if (state.ticketOffers.length === 0) return null;
  return (
    <>
      <ThemedText type="smallBold">Was es gibt</ThemedText>
      {state.ticketOffers.map((o) => (
        <Card key={o.id}>
          <ThemedText>{o.title}</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {o.priceCents ? formatEuro(o.priceCents) : 'Preis folgt'}
          </ThemedText>
        </Card>
      ))}
    </>
  );
}
