import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ConfirmDialog } from '@/components/confirm-dialog';
import { StatBar } from '@/components/stat-bar';
import { ThemedText } from '@/components/themed-text';
import { Button, Card, Screen } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import type { AlcoholChoice, DietChoice, Preferences, Tutor } from '@/data/types';
import { localeTag, useT } from '@/i18n';
import {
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
  const t = useT();

  const byUser = useMemo(() => new Map(state.preferences.map((p) => [p.userId, p])), [state.preferences]);
  // The server sorts case-sensitively ("Zoe" before "anna"); sort like a list in the app's language instead
  const byName = (a: Tutor, b: Tutor) => a.name.localeCompare(b.name, localeTag());
  const admins = state.tutors.filter((tutor) => tutor.role === 'admin').sort(byName);
  const tutors = state.tutors.filter((tutor) => tutor.role !== 'admin').sort(byName);
  const erstis = [...state.erstis].sort(byName);
  // Only answers of Erstis that still exist count
  const answers = state.erstis.map((e) => byUser.get(e.id)).filter((p): p is Preferences => !!p);
  const totals = preferenceTotals(answers);

  if (!ready) return null;
  if (!isAdmin) {
    return (
      <Screen title={t.screens.adminUsers} inTabs={false}>
        <ThemedText>{t.admin.onlyAdmins}</ThemedText>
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
    <Screen title={t.screens.adminUsers} inTabs={false}>
      <ThemedText type="small" themeColor="textSecondary">
        {t.admin.intro}
      </ThemedText>

      <ThemedText type="smallBold">{t.admin.answers}</ThemedText>
      <Card>
        <StatBar label={t.admin.answered} count={totals.answered} total={state.erstis.length} />
        <ThemedText type="small" themeColor="textSecondary">
          {t.admin.withNotes(totals.withNote)}
        </ThemedText>
      </Card>
      <Card>
        <ThemedText type="smallBold">{t.admin.alcohol}</ThemedText>
        {ALCOHOL.map((c) => (
          <StatBar key={c} label={t.prefs.alcohol[c]} count={totals.alcohol[c]} total={totals.answered} />
        ))}
      </Card>
      <Card>
        <ThemedText type="smallBold">{t.admin.diet}</ThemedText>
        {DIET.map((c) => (
          <StatBar key={c} label={t.prefs.diet[c]} count={totals.diet[c]} total={totals.answered} />
        ))}
      </Card>

      <TicketStatsSection />

      <ThemedText type="smallBold">{t.admin.accounts}</ThemedText>

      <ThemedText type="smallBold">{t.admin.admins(admins.length)}</ThemedText>
      {admins.map((p) => row(p, false))}
      <ThemedText type="smallBold">{t.admin.tutors(tutors.length)}</ThemedText>
      {tutors.length === 0 && <Empty />}
      {tutors.map((p) => row(p, true))}
      <ThemedText type="smallBold">{t.admin.erstis(erstis.length)}</ThemedText>
      {erstis.length === 0 && <Empty />}
      {erstis.map((p) => row(p, true))}

      <ConfirmDialog
        visible={!!pending}
        title={t.admin.deleteTitle(pending?.name)}
        message={t.admin.deleteMessage}
        confirmLabel={t.admin.deleteConfirm}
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
  const t = useT();

  return (
    <>
      <ThemedText type="smallBold">{t.tabs.tickets}</ThemedText>
      {stats.perOffer.length === 0 ? (
        <ThemedText type="small" themeColor="textSecondary">
          {t.admin.noOffers}
        </ThemedText>
      ) : (
        <>
          <Card>
            <ThemedText>
              {t.offer.collected(formatEuro(totals.collectedCents))}
              {totals.cardCents ? ` (${t.offer.cardPart(formatEuro(totals.cardCents))})` : ''}
              {totals.paypalCents ? ` (${t.offer.paypalPart(formatEuro(totals.paypalCents))})` : ''}
              {totals.openCents ? ` · ${t.tutorTickets.openCount(formatEuro(totals.openCents))}` : ''}
            </ThemedText>
            <StatBar label={t.admin.paid} count={totals.paid} total={totals.sold} detail={t.admin.ofTickets(totals.sold)} />
            <StatBar label={t.admin.checkedIn} count={totals.checkedIn} total={totals.sold} />
          </Card>
          {stats.perOffer.map((o) => (
            <Card key={o.offer.id}>
              <ThemedText type="smallBold">{o.offer.title}</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {o.offer.priceCents ? formatEuro(o.offer.priceCents) : t.tutorTickets.noPrice} ·{' '}
                {o.sold === 0
                  ? t.admin.noTickets
                  : `${t.admin.soldTickets(o.sold, o.offer.capacity)} · ${t.offer.collected(formatEuro(o.collectedCents))}${
                      o.cardCents ? ` (${t.offer.cardPart(formatEuro(o.cardCents))})` : ''
                    }${
                      o.paypalCents ? ` (${t.offer.paypalPart(formatEuro(o.paypalCents))})` : ''
                    }${
                      o.openCents ? ` · ${t.tutorTickets.openCount(formatEuro(o.openCents))}` : ''
                    }`}
              </ThemedText>
              {o.offer.capacity ? (
                <StatBar label={t.admin.booked} count={o.sold} total={o.offer.capacity} detail={t.admin.ofPlaces(o.offer.capacity)} />
              ) : null}
              {o.sold > 0 && (
                <>
                  <StatBar label={t.admin.paid} count={o.paid} total={o.sold} detail={o.open ? t.tutorTickets.openCount(o.open) : undefined} />
                  <StatBar label={t.admin.checkedIn} count={o.checkedIn} total={o.sold} />
                </>
              )}
            </Card>
          ))}
          {stats.cashByCollector.length > 0 && (
            <Card>
              <ThemedText type="smallBold">{t.admin.cashWith}</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {t.admin.cashHint}
              </ThemedText>
              {stats.cashByCollector.map((c) => (
                <View key={c.collectorId || `name:${c.collectorName ?? ''}`} style={styles.cashRow}>
                  <ThemedText type="small" style={styles.body}>
                    {(c.collectorId && names.get(c.collectorId)) ||
                      (c.collectorName
                        ? `${c.collectorName}${c.collectorId ? '' : ` ${t.admin.formerAccount}`}`
                        : c.collectorId
                          ? t.admin.deletedAccount
                          : t.offer.noCollector)}
                  </ThemedText>
                  <ThemedText type="small">
                    {t.admin.ticketCount(c.count)} · {formatEuro(c.cents)}
                  </ThemedText>
                </View>
              ))}
            </Card>
          )}
        </>
      )}
    </>
  );
}

function Empty() {
  const t = useT();
  return (
    <ThemedText type="small" themeColor="textSecondary">
      {t.admin.nobody}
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
  const t = useT();
  const since = person.createdAt
    ? new Date(person.createdAt).toLocaleDateString(localeTag(), { day: '2-digit', month: '2-digit', year: 'numeric' })
    : undefined;

  return (
    <Card>
      <View style={styles.header}>
        <View style={styles.body}>
          <ThemedText>{person.name}</ThemedText>
          {since && (
            <ThemedText type="small" themeColor="textSecondary">
              {t.admin.registered(since)}
            </ThemedText>
          )}
          {showPreferences && (
            <ThemedText type="small" themeColor="textSecondary">
              {preferences ? t.prefs.summary(preferences.alcohol, preferences.diet) : t.prefs.noneYet}
            </ThemedText>
          )}
          {showPreferences && preferences?.note ? <ThemedText type="small">„{preferences.note}“</ThemedText> : null}
        </View>
        {onDelete && <Button label={t.common.delete} variant="secondary" onPress={onDelete} />}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  body: { flex: 1, gap: Spacing.half },
  cashRow: { flexDirection: 'row', gap: Spacing.two },
});
