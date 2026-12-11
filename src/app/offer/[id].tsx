import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button, Card, Checkbox, Chip, Field, Row, Screen } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import type { TicketOffer } from '@/data/types';
import { formatEuro, parseEuro, useIsOfferAdmin, useOPhase, useTutorNames, useMeId } from '@/store/ophase-store';

export default function OfferScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { state, ready } = useOPhase();
  const offer = state.ticketOffers.find((o) => o.id === id);
  if (!ready) return null;
  if (!offer) {
    return (
      <Screen title="Nicht gefunden" inTabs={false}>
        <ThemedText>Dieses Ticket-Angebot gibt es nicht mehr.</ThemedText>
        <Row>
          <Button label="Zurück" variant="secondary" onPress={() => router.back()} />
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
  const isOfferAdmin = useIsOfferAdmin();
  const [price, setPrice] = useState(offer.priceCents ? (offer.priceCents / 100).toFixed(2).replace('.', ',') : '');
  const [capacity, setCapacity] = useState(offer.capacity ? String(offer.capacity) : '');
  const [holder, setHolder] = useState('');
  const [search, setSearch] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [erstiSearch, setErstiSearch] = useState('');

  const tickets = state.tickets.filter((t) => t.offerId === offer.id);
  const shown = tickets.filter(
    (t) =>
      !search.trim() ||
      t.holderName.toLowerCase().includes(search.trim().toLowerCase()) ||
      t.code.includes(search.trim().toUpperCase()),
  );
  const paid = tickets.filter((t) => t.paid);
  const withTicket = new Set(tickets.map((t) => t.userId).filter(Boolean));
  const erstiMatches = erstiSearch.trim()
    ? state.erstis
        .filter((e) => !withTicket.has(e.id) && e.name.toLowerCase().includes(erstiSearch.trim().toLowerCase()))
        .slice(0, 8)
    : [];
  const full = !!offer.capacity && tickets.length >= offer.capacity;

  // Cash per tutor, so the group can settle up after the week
  const perTutor = new Map<string, number>();
  for (const t of paid) {
    const key = t.collectedBy ? (names.get(t.collectedBy) ?? 'Unbekannt') : 'Ohne Angabe';
    perTutor.set(key, (perTutor.get(key) ?? 0) + offer.priceCents);
  }

  const priceCents = parseEuro(price);
  const capacityNum = capacity.trim() ? Number(capacity) : undefined;
  const settingsValid =
    (!isOfferAdmin || priceCents !== undefined) &&
    (capacityNum === undefined || (Number.isInteger(capacityNum) && capacityNum > 0));

  const addTicket = async (isPaid: boolean) => {
    if (!holder.trim() || full) return;
    const ok = await dispatch({ type: 'addTicket', offerId: offer.id, holderName: holder, paid: isPaid, collectedBy: meId });
    if (ok) setHolder('');
  };

  return (
    <Screen title={offer.title} inTabs={false}>
      <Stack.Screen options={{ title: offer.title }} />

      <Card>
        <ThemedText type="smallBold">
          {paid.length} bezahlt · {formatEuro(paid.length * offer.priceCents)} eingesammelt
        </ThemedText>
        {[...perTutor].map(([name, cents]) => (
          <ThemedText key={name} type="small" themeColor="textSecondary">
            {name}: {formatEuro(cents)}
          </ThemedText>
        ))}
        {!meId && (
          <ThemedText type="small" themeColor="textSecondary">
            Tipp: Unter „Team“ „Das bin ich“ wählen, dann wird gespeichert, wer das Geld hat.
          </ThemedText>
        )}
      </Card>

      <ThemedText type="smallBold">Ersti mit App</ThemedText>
      <Row>
        <Button
          label="QR-Code scannen"
          onPress={() => router.push({ pathname: '/scan', params: { offerId: offer.id } })}
          disabled={full}
        />
      </Row>
      <Row>
        <Field placeholder="Oder Ersti-Konto suchen…" value={erstiSearch} onChangeText={setErstiSearch} />
      </Row>
      {erstiMatches.map((e) => (
        <Row key={e.id}>
          <ThemedText style={styles.body}>{e.name}</ThemedText>
          <Button
            label="Bar bezahlt"
            disabled={full}
            onPress={async () => {
              const ok = await dispatch({
                type: 'addTicket',
                offerId: offer.id,
                holderName: e.name,
                userId: e.id,
                paid: true,
                collectedBy: meId,
              });
              if (ok) setErstiSearch('');
            }}
          />
        </Row>
      ))}

      <ThemedText type="smallBold">Person ohne App eintragen</ThemedText>
      <Row>
        <Field placeholder="Name" value={holder} onChangeText={setHolder} onSubmitEditing={() => addTicket(true)} />
      </Row>
      <Row>
        <Button label="Bar bezahlt" onPress={() => addTicket(true)} disabled={!holder.trim() || full} />
        <Button label="Reservieren, zahlt später" variant="secondary" onPress={() => addTicket(false)} disabled={!holder.trim() || full} />
      </Row>
      {full && <ThemedText type="small">Alle {offer.capacity} Plätze sind vergeben.</ThemedText>}

      <ThemedText type="smallBold">
        Teilnehmende ({tickets.length}
        {offer.capacity ? `/${offer.capacity}` : ''})
      </ThemedText>
      {tickets.length > 5 && (
        <Row>
          <Field placeholder="Suchen (Name oder Code)" value={search} onChangeText={setSearch} />
        </Row>
      )}
      {shown.map((t) => (
        <Card key={t.id}>
          <View style={styles.header}>
            <View style={styles.body}>
              <ThemedText>{t.holderName}</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                Code {t.code} ·{' '}
                {t.paid
                  ? `bezahlt${t.collectedBy ? ` bei ${names.get(t.collectedBy) ?? '?'}` : ''}`
                  : 'noch nicht bezahlt'}
              </ThemedText>
            </View>
            <View style={styles.checkin}>
              <Checkbox checked={t.checkedIn} onPress={() => dispatch({ type: 'toggleCheckIn', ticketId: t.id })} />
              <ThemedText type="small" themeColor="textSecondary">
                Da
              </ThemedText>
            </View>
          </View>
          <Row>
            <Chip
              label={t.paid ? 'Bezahlt ✓' : 'Als bezahlt markieren'}
              selected={t.paid}
              onPress={() =>
                dispatch({ type: 'setTicketPaid', ticketId: t.id, paid: !t.paid, collectedBy: meId })
              }
            />
            <Chip label="Entfernen" onPress={() => dispatch({ type: 'removeTicket', ticketId: t.id })} />
          </Row>
        </Card>
      ))}

      <ThemedText type="smallBold">Einstellungen</ThemedText>
      <Row>
        {isOfferAdmin && (
          <Field placeholder="Preis in €" value={price} onChangeText={setPrice} inputMode="decimal" />
        )}
        <Field placeholder="Max. Plätze (optional)" value={capacity} onChangeText={setCapacity} inputMode="numeric" />
      </Row>
      {!isOfferAdmin && (
        <ThemedText type="small" themeColor="textSecondary">
          Preis und Löschen: nur für Admins.
        </ThemedText>
      )}
      <Row>
        <Button
          label="Speichern"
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
        {!isOfferAdmin ? null : confirmDelete ? (
          <>
            <Button
              label="Ja, mit allen Tickets löschen"
              variant="danger"
              onPress={() => {
                router.back();
                dispatch({ type: 'removeOffer', offerId: offer.id });
              }}
            />
            <Button label="Abbrechen" variant="secondary" onPress={() => setConfirmDelete(false)} />
          </>
        ) : (
          <Button label="Angebot löschen" variant="danger" onPress={() => setConfirmDelete(true)} />
        )}
      </Row>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  body: { flex: 1 },
  checkin: { alignItems: 'center', gap: Spacing.half },
});
