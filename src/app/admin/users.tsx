import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ConfirmDialog } from '@/components/confirm-dialog';
import { StatBar } from '@/components/stat-bar';
import { ThemedText } from '@/components/themed-text';
import { Button, Card, Screen } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import type { AlcoholChoice, DietChoice, Preferences, Tutor } from '@/data/types';
import {
  ALCOHOL_LABELS,
  DIET_LABELS,
  formatEuro,
  preferenceTotals,
  ticketStats,
  useIsAdmin,
  useMeId,
  useOPhase,
  usePersonNames,
} from '@/store/ophase-store';

const ALCOHOL: AlcoholChoice[] = ['yes', 'no', 'unknown'];
const DIET: DietChoice[] = ['all', 'vegetarian', 'vegan', 'unknown'];

/**
 * Admins only: statistics on the Erstis' planning answers and on tickets and cash, then every
 * account by role, for cleaning up registrations. Roles still come from the sign-up code; e-mails
 * stay hidden.
 */
export default function AdminUsersScreen() {
  const { state, ready, dispatch } = useOPhase();
  const isAdmin = useIsAdmin();
  const meId = useMeId();
  // The account waiting for "Are you sure?"
  const [pending, setPending] = useState<Tutor>();
  const [busy, setBusy] = useState(false);

  const byUser = useMemo(() => new Map(state.preferences.map((p) => [p.userId, p])), [state.preferences]);
  // The server sorts case-sensitively ("Zoe" before "anna"); sort like a German list instead
  const byName = (a: Tutor, b: Tutor) => a.name.localeCompare(b.name, 'de');
  const admins = state.tutors.filter((t) => t.role === 'admin').sort(byName);
  const tutors = state.tutors.filter((t) => t.role !== 'admin').sort(byName);
  const erstis = [...state.erstis].sort(byName);
  // Only answers of Erstis that still exist count
  const answers = state.erstis.map((e) => byUser.get(e.id)).filter((p): p is Preferences => !!p);
  const totals = preferenceTotals(answers);

  if (!ready) return null;
  if (!isAdmin) {
    return (
      <Screen title="Konten & Statistik" inTabs={false}>
        <ThemedText>Diese Seite ist nur für Admins.</ThemedText>
      </Screen>
    );
  }

  const row = (person: Tutor, deletable: boolean) => (
    <PersonRow
      key={person.id}
      person={person}
      // Erstis carry no role in the list; only they answer the planning questions
      showPreferences={!person.role || person.role === 'ersti'}
      preferences={byUser.get(person.id)}
      onDelete={deletable && person.id !== meId ? () => setPending(person) : undefined}
    />
  );

  const remove = async () => {
    if (!pending) return;
    setBusy(true);
    // On failure the error banner says why; the dialog closes either way
    await dispatch({ type: 'deleteUser', userId: pending.id });
    setBusy(false);
    setPending(undefined);
  };

  return (
    <Screen title="Konten & Statistik" inTabs={false}>
      <ThemedText type="small" themeColor="textSecondary">
        Hier räumst du Registrierungen auf. Wer welche Rolle hat, bestimmt der Aktivierungscode beim Registrieren.
        Admins kann nur der Server-Admin im Dashboard entfernen.
      </ThemedText>

      <ThemedText type="smallBold">Angaben der Erstis</ThemedText>
      <Card>
        <StatBar label="Haben geantwortet" count={totals.answered} total={state.erstis.length} />
        <ThemedText type="small" themeColor="textSecondary">
          {totals.withNote} mit Notiz. Die Notizen stehen unten bei den Erstis.
        </ThemedText>
      </Card>
      <Card>
        <ThemedText type="smallBold">Alkohol</ThemedText>
        {ALCOHOL.map((c) => (
          <StatBar key={c} label={ALCOHOL_LABELS[c]} count={totals.alcohol[c]} total={totals.answered} />
        ))}
      </Card>
      <Card>
        <ThemedText type="smallBold">Essen</ThemedText>
        {DIET.map((c) => (
          <StatBar key={c} label={DIET_LABELS[c]} count={totals.diet[c]} total={totals.answered} />
        ))}
      </Card>

      <TicketStatsSection />

      <ThemedText type="smallBold">Konten</ThemedText>

      <ThemedText type="smallBold">Admins ({admins.length})</ThemedText>
      {admins.map((p) => row(p, false))}
      <ThemedText type="smallBold">Tutor:innen ({tutors.length})</ThemedText>
      {tutors.length === 0 && <Empty />}
      {tutors.map((p) => row(p, true))}
      <ThemedText type="smallBold">Erstis ({erstis.length})</ThemedText>
      {erstis.length === 0 && <Empty />}
      {erstis.map((p) => row(p, true))}

      <ConfirmDialog
        visible={!!pending}
        title={`${pending?.name ?? 'Konto'} wirklich löschen?`}
        message="Das Konto wird mit allen Tickets, Chatnachrichten und Angaben endgültig gelöscht. Bezahlte Tickets verschwinden dabei auch aus der Abrechnung. Das lässt sich nicht rückgängig machen."
        confirmLabel="Endgültig löschen"
        busy={busy}
        onConfirm={remove}
        onCancel={() => setPending(undefined)}
      />
    </Screen>
  );
}

/** Tickets sold and paid per offer and overall, and who holds how much cash. */
function TicketStatsSection() {
  const { state } = useOPhase();
  const names = usePersonNames();
  const stats = useMemo(() => ticketStats(state.ticketOffers, state.tickets), [state.ticketOffers, state.tickets]);
  const { totals } = stats;

  return (
    <>
      <ThemedText type="smallBold">Tickets</ThemedText>
      {stats.perOffer.length === 0 ? (
        <ThemedText type="small" themeColor="textSecondary">
          Noch keine Ticket-Angebote.
        </ThemedText>
      ) : (
        <>
          <Card>
            <ThemedText>
              {formatEuro(totals.collectedCents)} eingesammelt
              {totals.openCents ? ` · ${formatEuro(totals.openCents)} offen` : ''}
            </ThemedText>
            <StatBar label="Bezahlt" count={totals.paid} total={totals.sold} detail={`von ${totals.sold} Tickets`} />
            <StatBar label="Eingecheckt" count={totals.checkedIn} total={totals.sold} />
          </Card>
          {stats.perOffer.map((o) => (
            <Card key={o.offer.id}>
              <ThemedText type="smallBold">{o.offer.title}</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {o.offer.priceCents ? formatEuro(o.offer.priceCents) : 'Preis noch nicht festgelegt'} ·{' '}
                {o.sold === 0
                  ? 'Noch keine Tickets'
                  : `${o.sold}${o.offer.capacity ? ` von ${o.offer.capacity}` : ''} Tickets · ${formatEuro(o.collectedCents)} eingesammelt${
                      o.openCents ? ` · ${formatEuro(o.openCents)} offen` : ''
                    }`}
              </ThemedText>
              {o.offer.capacity ? (
                <StatBar label="Ausgelastet" count={o.sold} total={o.offer.capacity} detail={`von ${o.offer.capacity} Plätzen`} />
              ) : null}
              {o.sold > 0 && (
                <>
                  <StatBar label="Bezahlt" count={o.paid} total={o.sold} detail={o.open ? `${o.open} offen` : undefined} />
                  <StatBar label="Eingecheckt" count={o.checkedIn} total={o.sold} />
                </>
              )}
            </Card>
          ))}
          {stats.cashByCollector.length > 0 && (
            <Card>
              <ThemedText type="smallBold">Bargeld bei</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                Zum Abrechnen: wer wie viele bezahlte Tickets angenommen hat.
              </ThemedText>
              {stats.cashByCollector.map((c) => (
                <View key={c.collectorId || 'none'} style={styles.cashRow}>
                  <ThemedText type="small" style={styles.body}>
                    {c.collectorId ? (names.get(c.collectorId) ?? 'Gelöschtes Konto') : 'Ohne Angabe'}
                  </ThemedText>
                  <ThemedText type="small">
                    {c.count} Ticket{c.count === 1 ? '' : 's'} · {formatEuro(c.cents)}
                  </ThemedText>
                </View>
              ))}
            </Card>
          )}
          <ThemedText type="small" themeColor="textSecondary">
            Beträge zum aktuellen Preis des Angebots.
          </ThemedText>
        </>
      )}
    </>
  );
}

function Empty() {
  return (
    <ThemedText type="small" themeColor="textSecondary">
      Noch niemand.
    </ThemedText>
  );
}

function PersonRow({
  person,
  preferences,
  showPreferences,
  onDelete,
}: {
  person: Tutor;
  preferences?: Preferences;
  showPreferences: boolean;
  /** Missing for accounts that can't be deleted here (admins, yourself) */
  onDelete?: () => void;
}) {
  const since = person.createdAt
    ? new Date(person.createdAt).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' })
    : undefined;

  return (
    <Card>
      <View style={styles.header}>
        <View style={styles.body}>
          <ThemedText>{person.name}</ThemedText>
          {since && (
            <ThemedText type="small" themeColor="textSecondary">
              Registriert am {since}
            </ThemedText>
          )}
          {showPreferences && (
            <ThemedText type="small" themeColor="textSecondary">
              {preferences
                ? `Alkohol: ${ALCOHOL_LABELS[preferences.alcohol]} · Essen: ${DIET_LABELS[preferences.diet]}`
                : 'Noch keine Angaben'}
            </ThemedText>
          )}
          {showPreferences && preferences?.note ? <ThemedText type="small">„{preferences.note}“</ThemedText> : null}
        </View>
        {onDelete && <Button label="Löschen" variant="secondary" onPress={onDelete} />}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  body: { flex: 1, gap: Spacing.half },
  cashRow: { flexDirection: 'row', gap: Spacing.two },
});
