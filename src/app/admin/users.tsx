import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ConfirmDialog } from '@/components/confirm-dialog';
import { ThemedText } from '@/components/themed-text';
import { Button, Card, Screen } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import type { Preferences, Tutor } from '@/data/types';
import {
  ALCOHOL_LABELS,
  DIET_LABELS,
  preferenceTotals,
  useIsAdmin,
  useMeId,
  useOPhase,
} from '@/store/ophase-store';

/**
 * Admins only: every account by role, for cleaning up registrations, and the Erstis' planning
 * answers (totals and per person). Roles still come from the sign-up code; e-mails stay hidden.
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
      <Screen title="Konten" inTabs={false}>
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
    <Screen title="Konten" inTabs={false}>
      <ThemedText type="small" themeColor="textSecondary">
        Hier räumst du Registrierungen auf. Wer welche Rolle hat, bestimmt der Aktivierungscode beim Registrieren.
        Admins kann nur der Server-Admin im Dashboard entfernen.
      </ThemedText>

      <ThemedText type="smallBold">Angaben der Erstis</ThemedText>
      <Card>
        <ThemedText>
          {totals.answered} von {state.erstis.length} Erstis haben geantwortet
        </ThemedText>
        <ThemedText type="small">
          Alkohol: {totals.alcohol.yes} ja · {totals.alcohol.no} nein · {totals.alcohol.unknown} keine Angabe
        </ThemedText>
        <ThemedText type="small">
          Essen: {totals.diet.all} alles · {totals.diet.vegetarian} vegetarisch · {totals.diet.vegan} vegan ·{' '}
          {totals.diet.unknown} keine Angabe
        </ThemedText>
      </Card>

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
});
