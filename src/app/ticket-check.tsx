import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button, Card, Field, Row, Screen } from '@/components/ui';
import { UserQrScanner } from '@/components/user-qr';
import { Accent, Spacing } from '@/constants/theme';
import type { Id, PaymentMethod } from '@/data/types';
import { useT } from '@/i18n';
import { checkTicket, formatEuro, qrCodeMatches, useMeId, useOPhase } from '@/store/ophase-store';

/** How long a "valid" result stays before the camera is ready for the next person */
const NEXT_AFTER_MS = 2000;

const COLORS = { valid: Accent, alreadyIn: '#C98A00', bad: '#D93F3F' };

type Scan = { userId: Id; forged?: boolean } | { code: string };

/**
 * Admission check for one ticket offer (?offerId=…): scan an Ersti's QR code or type a ticket
 * code, see at once whether the ticket is valid. Valid tickets are checked in right away;
 * unpaid ones can be paid and checked in, missing ones sold, on the spot.
 */
export default function TicketCheckScreen() {
  const { offerId } = useLocalSearchParams<{ offerId: string }>();
  const { state, dispatch } = useOPhase();
  const meId = useMeId();
  const t = useT();
  const [scan, setScan] = useState<Scan>();
  /** This screen just checked the scanned ticket in: show "valid" (not "already in"), offer undo */
  const [admitted, setAdmitted] = useState(false);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);

  const offer = state.ticketOffers.find((o) => o.id === offerId);
  const result =
    offer && scan && !('forged' in scan && scan.forged) ? checkTicket(offer.id, state.tickets, scan) : undefined;
  const admittedTicket = admitted && result && 'ticket' in result ? result.ticket : undefined;
  const justAdmitted = !!admittedTicket;

  // After a valid ticket, back to the camera by itself
  useEffect(() => {
    if (!justAdmitted) return;
    const timer = setTimeout(() => next(), NEXT_AFTER_MS);
    return () => clearTimeout(timer);
  }, [justAdmitted]);

  if (!offer) {
    return (
      <Screen title={t.screens.ticketCheck} inTabs={false}>
        <ThemedText>{t.scan.offerNotFound}</ThemedText>
      </Screen>
    );
  }

  function next() {
    setScan(undefined);
    setAdmitted(false);
  }

  const sold = state.tickets.filter((x) => x.offerId === offer.id);
  const inside = sold.filter((x) => x.checkedIn).length;
  const ersti = scan && 'userId' in scan ? state.erstis.find((e) => e.id === scan.userId) : undefined;
  const methodLabel = (method: PaymentMethod) => (method === 'card' ? t.scan.paidCard : t.scan.paidCash);

  const run = async (action: Parameters<typeof dispatch>[0]) => {
    setBusy(true);
    const ok = await dispatch(action);
    setBusy(false);
    return ok;
  };

  /** A scanned QR code: only the person's real one (with its secret) counts */
  const checkQr = (userId: Id, qrCode?: string) => {
    const person = state.erstis.find((e) => e.id === userId);
    if (!qrCodeMatches(person, qrCode)) setScan({ userId, forged: true });
    else check({ userId });
  };

  /** Show the result; a paid ticket that isn't in yet is checked in without a tap */
  const check = async (who: Scan) => {
    setScan(who);
    const found = checkTicket(offer.id, state.tickets, who);
    if (found.kind !== 'valid') return;
    setAdmitted(true); // shown as valid straight away, not as "already in" once the check-in lands
    if (!(await run({ type: 'setCheckIn', ticketId: found.ticket.id, checkedIn: true }))) setAdmitted(false);
  };

  const payAndAdmit = async (ticketId: Id, method: PaymentMethod) => {
    if (!(await run({ type: 'setTicketPaid', ticketId, paid: true, method, collectedBy: meId }))) return;
    setAdmitted(true);
    if (!(await run({ type: 'setCheckIn', ticketId, checkedIn: true }))) setAdmitted(false);
  };

  const sellAndAdmit = async (method: PaymentMethod) => {
    if (!ersti) return;
    setAdmitted(true);
    const ok = await run({
      type: 'addTicket',
      offerId: offer.id,
      holderName: ersti.name,
      userId: ersti.id,
      paid: true,
      method,
      collectedBy: meId,
      checkedIn: true,
    });
    if (!ok) setAdmitted(false);
  };

  const checkCode = () => {
    if (!code.trim()) return;
    check({ code: code.trim().toUpperCase() });
    setCode('');
  };

  const verdict = (() => {
    if (scan && 'forged' in scan && scan.forged) return { color: COLORS.bad, text: `✗ ${t.ticketCheck.forged}` };
    if (!result) return undefined;
    if (justAdmitted) return { color: COLORS.valid, text: `✓ ${t.ticketCheck.valid}` };
    if (result.kind === 'alreadyIn') return { color: COLORS.alreadyIn, text: `⚠ ${t.ticketCheck.alreadyIn}` };
    if (result.kind === 'unpaid') return { color: COLORS.bad, text: `✗ ${t.ticketCheck.unpaid}` };
    if (scan && 'code' in scan) return { color: COLORS.bad, text: `✗ ${t.ticketCheck.codeNotFound(scan.code)}` };
    if (!ersti) return { color: COLORS.bad, text: `✗ ${t.ticketCheck.unknown}` };
    return { color: COLORS.bad, text: `✗ ${t.ticketCheck.none(offer.title)}` };
  })();
  const holder = result && 'ticket' in result ? result.ticket.holderName : ersti?.name;

  return (
    <Screen title={`${t.screens.ticketCheck}: ${offer.title}`} inTabs={false}>
      <Stack.Screen options={{ title: t.screens.ticketCheck }} />
      <ThemedText type="smallBold">
        {offer.title}
        {offer.priceCents ? ` · ${formatEuro(offer.priceCents)}` : ''}
      </ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {t.ticketCheck.counter(inside, sold.length)}
      </ThemedText>

      {!scan ? (
        <>
          <UserQrScanner onScan={checkQr} />
          <Row>
            <Field
              placeholder={t.ticketCheck.code}
              value={code}
              onChangeText={setCode}
              autoCapitalize="characters"
              onSubmitEditing={checkCode}
            />
            <Button label={t.ticketCheck.checkCode} onPress={checkCode} disabled={!code.trim()} />
          </Row>
        </>
      ) : (
        <Card>
          {verdict && (
            <View style={[styles.verdict, { backgroundColor: verdict.color }]}>
              <ThemedText type="subtitle" style={styles.verdictText}>
                {verdict.text}
              </ThemedText>
              {holder ? <ThemedText style={styles.verdictText}>{holder}</ThemedText> : null}
            </View>
          )}

          {result?.kind === 'alreadyIn' && !justAdmitted && (
            <ThemedText type="small">{t.ticketCheck.alreadyInHint}</ThemedText>
          )}

          {result?.kind === 'unpaid' && (
            <Row>
              {(['cash', 'card'] as const).map((method) => (
                <Button
                  key={method}
                  label={t.ticketCheck.payAndAdmit(methodLabel(method))}
                  variant={method === 'card' ? 'secondary' : undefined}
                  disabled={busy}
                  onPress={() => payAndAdmit(result.ticket.id, method)}
                />
              ))}
            </Row>
          )}

          {result?.kind === 'none' && ersti && (
            <Row>
              {(['cash', 'card'] as const).map((method) => (
                <Button
                  key={method}
                  label={t.ticketCheck.sellAndAdmit(methodLabel(method))}
                  variant={method === 'card' ? 'secondary' : undefined}
                  disabled={busy}
                  onPress={() => sellAndAdmit(method)}
                />
              ))}
            </Row>
          )}

          <Row>
            <Button label={t.ticketCheck.next} onPress={next} disabled={busy} />
            {admittedTicket && (
              <Button
                label={t.ticketCheck.undo}
                variant="secondary"
                disabled={busy}
                onPress={async () => {
                  if (await run({ type: 'setCheckIn', ticketId: admittedTicket.id, checkedIn: false })) next();
                }}
              />
            )}
          </Row>
        </Card>
      )}

      <Row>
        <Button label={t.common.done} variant="secondary" onPress={() => router.back()} />
      </Row>
    </Screen>
  );
}

const styles = StyleSheet.create({
  verdict: { borderRadius: Spacing.two, padding: Spacing.four, gap: Spacing.one, alignItems: 'center' },
  verdictText: { color: '#FFFFFF', textAlign: 'center' },
});
