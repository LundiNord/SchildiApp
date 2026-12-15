import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { ThemedText } from '@/components/themed-text';
import { Button, Card, Row, Screen } from '@/components/ui';
import { UserQrScanner } from '@/components/user-qr';
import type { Ersti, Ticket } from '@/data/types';
import { useT } from '@/i18n';
import { formatEuro, qrCodeMatches, useMeId, useOPhase } from '@/store/ophase-store';

/**
 * Tutors scan an Ersti's QR code for one ticket offer:
 * no ticket yet → sell one (paid in cash or by card); existing ticket → mark paid or check in.
 */
export default function ScanScreen() {
  const { offerId } = useLocalSearchParams<{ offerId: string }>();
  const { state, dispatch } = useOPhase();
  const meId = useMeId();
  const t = useT();
  const [scanned, setScanned] = useState<{ ersti?: Ersti; userId: string; forged?: boolean }>();
  const [busy, setBusy] = useState(false);

  const offer = state.ticketOffers.find((o) => o.id === offerId);
  if (!offer) {
    return (
      <Screen title={t.scan.title} inTabs={false}>
        <ThemedText>{t.scan.offerNotFound}</ThemedText>
      </Screen>
    );
  }

  const ticket: Ticket | undefined =
    scanned && !scanned.forged
      ? state.tickets.find((x) => x.offerId === offer.id && x.userId === scanned.userId)
      : undefined;

  const onScan = (userId: string, qrCode?: string) => {
    if (scanned) return;
    const ersti = state.erstis.find((e) => e.id === userId);
    // Only the person's real QR code (with its secret) counts, not one made from their account id
    if (!qrCodeMatches(ersti, qrCode)) setScanned({ userId, ersti, forged: true });
    else setScanned({ userId, ersti });
  };

  // Unmounting the result shows the camera again, which starts fresh
  const next = () => setScanned(undefined);

  const run = async (action: Parameters<typeof dispatch>[0]) => {
    setBusy(true);
    await dispatch(action);
    setBusy(false);
  };

  return (
    <Screen title={`${t.scan.title}: ${offer.title}`} inTabs={false}>
      <ThemedText type="smallBold">
        {offer.title}
        {offer.priceCents ? ` · ${formatEuro(offer.priceCents)}` : ''}
      </ThemedText>

      {!scanned ? (
        <UserQrScanner onScan={onScan} />
      ) : (
        <Card>
          <ThemedText type="smallBold">{scanned.ersti?.name ?? t.scan.unknownAccount}</ThemedText>
          {scanned.forged ? (
            <ThemedText type="small">{t.scan.forged}</ThemedText>
          ) : !scanned.ersti ? (
            <ThemedText type="small">
              {t.scan.notAnErsti}
            </ThemedText>
          ) : !ticket ? (
            <>
              <ThemedText type="small" themeColor="textSecondary">
                {t.scan.noTicket}
              </ThemedText>
              <Row>
                {(['cash', 'card'] as const).map((method) => (
                  <Button
                    key={method}
                    label={busy ? '…' : method === 'card' ? t.scan.sellCard : t.scan.sell}
                    variant={method === 'card' ? 'secondary' : undefined}
                    disabled={busy}
                    onPress={() =>
                      run({
                        type: 'addTicket',
                        offerId: offer.id,
                        holderName: scanned.ersti!.name,
                        userId: scanned.userId,
                        paid: true,
                        method,
                        collectedBy: meId,
                      })
                    }
                  />
                ))}
              </Row>
            </>
          ) : (
            <>
              <ThemedText>
                {ticket.paid ? t.erstiTickets.paid : t.scan.notPaid}
                {ticket.checkedIn ? ` · ${t.scan.alreadyIn}` : ''}
              </ThemedText>
              <Row>
                {!ticket.paid &&
                  (['cash', 'card'] as const).map((method) => (
                    <Button
                      key={method}
                      label={method === 'card' ? t.scan.paidCard : t.scan.paidCash}
                      variant={method === 'card' ? 'secondary' : undefined}
                      disabled={busy}
                      onPress={() =>
                        run({ type: 'setTicketPaid', ticketId: ticket.id, paid: true, method, collectedBy: meId })
                      }
                    />
                  ))}
                {!ticket.checkedIn && (
                  <Button
                    label={t.scan.checkIn}
                    variant="secondary"
                    disabled={busy}
                    onPress={() => run({ type: 'setCheckIn', ticketId: ticket.id, checkedIn: true })}
                  />
                )}
              </Row>
            </>
          )}
          <Row>
            <Button label={t.scan.next} variant="secondary" onPress={next} />
          </Row>
        </Card>
      )}

      <Row>
        <Button label={t.common.done} variant="secondary" onPress={() => router.back()} />
      </Row>
    </Screen>
  );
}
