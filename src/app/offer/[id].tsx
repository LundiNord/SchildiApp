import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ConfirmDialog } from '@/components/confirm-dialog';
import { ThemedText } from '@/components/themed-text';
import { Button, Card, Checkbox, Chip, Field, Row, Screen } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import type { PaymentMethod, Ticket, TicketOffer } from '@/data/types';
import { useI18n, useT } from '@/i18n';
import { formatEuro, paidAmount, parseEuro, useIsAdmin, useMeId, useOPhase, useTutorNames } from '@/store/ophase-store';

export default function OfferScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { state, ready } = useOPhase();
  const t = useT();
  const offer = state.ticketOffers.find((o) => o.id === id);
  if (!ready) return null;
  if (!offer) {
    return (
      <Screen title={t.event.notFoundTitle} inTabs={false}>
        <ThemedText>{t.offer.notFound}</ThemedText>
        <Row>
          <Button label={t.common.back} variant="secondary" onPress={() => router.back()} />
        </Row>
      </Screen>
    );
  }
  return <OfferDetail key={offer.id} offer={offer} />;
}

function OfferDetail({ offer }: { offer: TicketOffer }) {
  const { state, dispatch } = useOPhase();
  const meId = useMeId();
  const names = useTutorNames();
  const isOfferAdmin = useIsAdmin();
  const { lang, t } = useI18n();
  const [price, setPrice] = useState(() => {
    if (!offer.priceCents) return '';
    const text = (offer.priceCents / 100).toFixed(2);
    return lang === 'de' ? text.replace('.', ',') : text;
  });
  const [capacity, setCapacity] = useState(offer.capacity ? String(offer.capacity) : '');
  const [holder, setHolder] = useState('');
  const [search, setSearch] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [erstiSearch, setErstiSearch] = useState('');
  // Removing a ticket also drops the record of who paid, so ask first
  const [removing, setRemoving] = useState<Ticket>();

  const tickets = state.tickets.filter((ticket) => ticket.offerId === offer.id);
  const shown = tickets.filter(
    (ticket) =>
      !search.trim() ||
      ticket.holderName.toLowerCase().includes(search.trim().toLowerCase()) ||
      ticket.code.includes(search.trim().toUpperCase()),
  );
  const paid = tickets.filter((ticket) => ticket.paid);
  const withTicket = new Set(tickets.map((ticket) => ticket.userId).filter(Boolean));
  const erstiMatches = erstiSearch.trim()
    ? state.erstis
        .filter((e) => !withTicket.has(e.id) && e.name.toLowerCase().includes(erstiSearch.trim().toLowerCase()))
        .slice(0, 8)
    : [];
  const full = !!offer.capacity && tickets.length >= offer.capacity;

  // Amounts as recorded at payment time, so later price changes don't rewrite them
  const sum = (list: Ticket[]) => list.reduce((total, ticket) => total + paidAmount(ticket, offer), 0);
  const collectorOf = (ticket: Ticket) =>
    (ticket.collectedBy && names.get(ticket.collectedBy)) || ticket.collectorName || undefined;
  const paidByCard = paid.filter((ticket) => ticket.method === 'card');
  const paidByPaypal = paid.filter((ticket) => ticket.method === 'paypal');
  // Cash per tutor, so the group can settle up after the week (card payments go to the Fachschaft's
  // bank account, PayPal to the admins' PayPal account)
  const perTutor = new Map<string, number>();
  for (const ticket of paid) {
    if (ticket.method === 'card' || ticket.method === 'paypal') continue;
    const key = collectorOf(ticket) ?? t.offer.noCollector;
    perTutor.set(key, (perTutor.get(key) ?? 0) + paidAmount(ticket, offer));
  }

  const priceCents = parseEuro(price);
  const capacityNum = capacity.trim() ? Number(capacity) : undefined;
  const settingsValid =
    (!isOfferAdmin || priceCents !== undefined) &&
    (capacityNum === undefined || (Number.isInteger(capacityNum) && capacityNum > 0));

  const addTicket = async (isPaid: boolean, method?: PaymentMethod) => {
    if (!holder.trim() || full) return;
    const ok = await dispatch({
      type: 'addTicket',
      offerId: offer.id,
      holderName: holder,
      paid: isPaid,
      method,
      collectedBy: meId,
    });
    if (ok) setHolder('');
  };

  return (
    <Screen title={offer.title} inTabs={false}>
      <Stack.Screen options={{ title: offer.title }} />

      <Card>
        <ThemedText type="smallBold">
          {t.tutorTickets.paidCount(paid.length)} · {t.offer.collected(formatEuro(sum(paid)))}
          {paidByCard.length ? ` (${t.offer.cardPart(formatEuro(sum(paidByCard)))})` : ''}
          {paidByPaypal.length ? ` (${t.offer.paypalPart(formatEuro(sum(paidByPaypal)))})` : ''}
        </ThemedText>
        {[...perTutor].map(([name, cents]) => (
          <ThemedText key={name} type="small" themeColor="textSecondary">
            {name}: {formatEuro(cents)}
          </ThemedText>
        ))}

      </Card>

      <ThemedText type="smallBold">{t.offer.erstiWithApp}</ThemedText>
      <Row>
        <Button
          label={t.screens.scan}
          onPress={() => router.push({ pathname: '/scan', params: { offerId: offer.id } })}
          disabled={full}
        />
      </Row>
      <Row>
        <Field placeholder={t.offer.searchErsti} value={erstiSearch} onChangeText={setErstiSearch} />
      </Row>
      {erstiMatches.map((e) => (
        <Row key={e.id}>
          <ThemedText style={styles.body}>{e.name}</ThemedText>
          {(['cash', 'card'] as const).map((method) => (
            <Button
              key={method}
              label={method === 'card' ? t.scan.paidCard : t.scan.paidCash}
              variant={method === 'card' ? 'secondary' : undefined}
              disabled={full}
              onPress={async () => {
                const ok = await dispatch({
                  type: 'addTicket',
                  offerId: offer.id,
                  holderName: e.name,
                  userId: e.id,
                  paid: true,
                  method,
                  collectedBy: meId,
                });
                if (ok) setErstiSearch('');
              }}
            />
          ))}
        </Row>
      ))}

      <ThemedText type="smallBold">{t.offer.withoutApp}</ThemedText>
      <Row>
        <Field placeholder={t.login.name} value={holder} onChangeText={setHolder} onSubmitEditing={() => addTicket(true)} />
      </Row>
      <Row>
        <Button label={t.scan.paidCash} onPress={() => addTicket(true, 'cash')} disabled={!holder.trim() || full} />
        <Button
          label={t.scan.paidCard}
          variant="secondary"
          onPress={() => addTicket(true, 'card')}
          disabled={!holder.trim() || full}
        />
        <Button label={t.offer.reserve} variant="secondary" onPress={() => addTicket(false)} disabled={!holder.trim() || full} />
      </Row>
      {full && <ThemedText type="small">{t.offer.full(offer.capacity ?? 0)}</ThemedText>}

      <ThemedText type="smallBold">
        {t.offer.participants(tickets.length, offer.capacity)}
      </ThemedText>
      {tickets.length > 5 && (
        <Row>
          <Field placeholder={t.offer.search} value={search} onChangeText={setSearch} />
        </Row>
      )}
      {shown.map((ticket) => (
        <Card key={ticket.id}>
          <View style={styles.header}>
            <View style={styles.body}>
              <ThemedText>{ticket.holderName}</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {t.erstiTickets.code(ticket.code)} ·{' '}
                {ticket.paid
                  ? t.offer.paidBy(collectorOf(ticket) ?? (ticket.collectedBy ? '?' : undefined), ticket.method)
                  : ticket.paypal
                    ? t.offer.paypalOpen
                    : t.offer.notPaid}
              </ThemedText>
            </View>
            <View style={styles.checkin}>
              <Checkbox checked={ticket.checkedIn} onPress={() => dispatch({ type: 'toggleCheckIn', ticketId: ticket.id })} />
              <ThemedText type="small" themeColor="textSecondary">
                {t.offer.present}
              </ThemedText>
            </View>
          </View>
          <Row>
            {ticket.paid ? (
              // Tap again to undo, e.g. after choosing the wrong method
              <Chip
                label={
                  ticket.method === 'card'
                    ? t.offer.paidCardChip
                    : ticket.method === 'paypal'
                      ? t.offer.paidPaypalChip
                      : t.offer.paidCashChip
                }
                selected
                onPress={() => dispatch({ type: 'setTicketPaid', ticketId: ticket.id, paid: false })}
              />
            ) : (
              // PayPal money arrives in the admins' account, so only they confirm it (the server checks too)
              paymentChoices(!!ticket.paypal && isOfferAdmin).map((method) => (
                <Chip
                  key={method}
                  label={
                    method === 'paypal' ? t.offer.paypalReceived : method === 'card' ? t.scan.paidCard : t.scan.paidCash
                  }
                  onPress={() =>
                    dispatch({ type: 'setTicketPaid', ticketId: ticket.id, paid: true, method, collectedBy: meId })
                  }
                />
              ))
            )}
            <Chip label={t.offer.remove} onPress={() => setRemoving(ticket)} />
          </Row>
        </Card>
      ))}
      <ConfirmDialog
        visible={!!removing}
        title={t.offer.removeTitle}
        message={removing ? t.offer.removeMessage(removing.holderName, removing.paid) : ''}
        confirmLabel={t.offer.remove}
        onCancel={() => setRemoving(undefined)}
        onConfirm={() => {
          if (removing) dispatch({ type: 'removeTicket', ticketId: removing.id });
          setRemoving(undefined);
        }}
      />

      <ThemedText type="smallBold">{t.offer.settings}</ThemedText>
      <Row>
        {isOfferAdmin && (
          <Field placeholder={t.tutorTickets.price} value={price} onChangeText={setPrice} inputMode="decimal" />
        )}
        <Field placeholder={t.offer.capacity} value={capacity} onChangeText={setCapacity} inputMode="numeric" />
      </Row>
      {!isOfferAdmin && (
        <ThemedText type="small" themeColor="textSecondary">
          {t.offer.adminsOnly}
        </ThemedText>
      )}
      <Row>
        <Button
          label={t.common.save}
          disabled={!settingsValid}
          onPress={() =>
            dispatch({
              type: 'updateOffer',
              offerId: offer.id,
              // Only admins may change the price, so others leave it out
              patch: isOfferAdmin ? { priceCents: priceCents!, capacity: capacityNum } : { capacity: capacityNum },
            })
          }
        />
        {!isOfferAdmin || paid.length > 0 ? null : confirmDelete ? (
          <>
            <Button
              label={t.offer.deleteConfirm}
              variant="danger"
              onPress={() => {
                router.back();
                dispatch({ type: 'removeOffer', offerId: offer.id });
              }}
            />
            <Button label={t.common.cancel} variant="secondary" onPress={() => setConfirmDelete(false)} />
          </>
        ) : (
          <Button label={t.offer.delete} variant="danger" onPress={() => setConfirmDelete(true)} />
        )}
      </Row>
      {isOfferAdmin && paid.length > 0 && (
        // The server refuses too (server/pb_hooks/tickets.pb.js): paid tickets are financial records
        <ThemedText type="small" themeColor="textSecondary">
          {t.offer.keptForAccounts}
        </ThemedText>
      )}
    </Screen>
  );
}

/** The ways to mark a ticket paid; PayPal only for admins on PayPal reservations. */
function paymentChoices(paypal: boolean): PaymentMethod[] {
  return paypal ? ['paypal', 'cash', 'card'] : ['cash', 'card'];
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  body: { flex: 1 },
  checkin: { alignItems: 'center', gap: Spacing.half },
});
