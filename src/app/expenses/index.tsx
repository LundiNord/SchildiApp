import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button, Card, Row, Screen } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { isStaff, type Expense } from '@/data/types';
import { useT } from '@/i18n';
import {
  expenseTotals,
  formatDate,
  formatDay,
  formatEuro,
  sortExpenses,
  useIsAdmin,
  useOPhase,
} from '@/store/ophase-store';

/**
 * Expenses ("Auslagen"): what tutors bought for the O-Phase with their own money. Tutors see
 * their own, admins see everyone's with totals per person and tick off what they paid back.
 */
export default function ExpensesScreen() {
  const { state, ready, auth, dispatch } = useOPhase();
  const isAdmin = useIsAdmin();
  const [showReimbursed, setShowReimbursed] = useState(false);
  const t = useT();

  if (!ready) return null;
  if (!isStaff(auth?.role)) {
    return (
      <Screen title={t.screens.expenses} inTabs={false}>
        <ThemedText>{t.expenses.onlyStaff}</ThemedText>
      </Screen>
    );
  }

  const all = sortExpenses(state.expenses);
  const totals = expenseTotals(all);
  const open = all.filter((e) => !e.reimbursed);
  const done = all.filter((e) => e.reimbursed);
  const eventTitle = (id?: string) => (id ? state.events.find((e) => e.id === id)?.title : undefined);

  const item = (e: Expense) => (
    <Card key={e.id} onPress={() => router.push({ pathname: '/expenses/[id]', params: { id: e.id } })}>
      <View style={styles.header}>
        <View style={styles.body}>
          <ThemedText type="smallBold">{e.title}</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {[formatDay(e.date), e.shop, eventTitle(e.eventId), isAdmin ? e.payerName : undefined]
              .filter(Boolean)
              .join(' · ')}
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {e.reimbursed
              ? t.expenses.reimbursedBy(e.reimbursedByName, e.reimbursedAt ? formatDate(e.reimbursedAt) : '')
              : t.expenses.notReimbursed}
          </ThemedText>
        </View>
        <ThemedText type="smallBold">{formatEuro(e.amountCents)}</ThemedText>
      </View>
      {isAdmin && (
        <Row>
          <Button
            label={e.reimbursed ? t.expenses.markOpen : t.expenses.markReimbursed}
            variant={e.reimbursed ? 'secondary' : 'primary'}
            onPress={() => dispatch({ type: 'setReimbursed', expenseId: e.id, reimbursed: !e.reimbursed })}
          />
        </Row>
      )}
    </Card>
  );

  return (
    <Screen title={t.screens.expenses} inTabs={false}>
      <ThemedText type="small" themeColor="textSecondary">
        {isAdmin ? t.expenses.introAdmin : t.expenses.intro}
      </ThemedText>
      <Row>
        <Button label={t.expenses.add} onPress={() => router.push({ pathname: '/expenses/[id]', params: { id: 'new' } })} />
      </Row>

      {all.length > 0 && (
        <Card>
          <ThemedText type="smallBold">
            {t.expenses.open}: {formatEuro(totals.openCents)}
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {t.expenses.reimbursed}: {formatEuro(totals.reimbursedCents)} · {t.expenses.total}: {formatEuro(totals.totalCents)}
          </ThemedText>
          {isAdmin && totals.perPayer.length > 0 && (
            <>
              <ThemedText type="smallBold" style={styles.perPayer}>
                {t.expenses.perPayer}
              </ThemedText>
              {totals.perPayer.map((p) => (
                <ThemedText key={p.userId ?? p.name} type="small" themeColor="textSecondary">
                  {p.name}: {t.expenses.payerLine(formatEuro(p.openCents), formatEuro(p.totalCents), p.count)}
                </ThemedText>
              ))}
            </>
          )}
        </Card>
      )}

      {all.length === 0 && <ThemedText themeColor="textSecondary">{t.expenses.none}</ThemedText>}
      {open.map(item)}
      {done.length > 0 && (
        <Row>
          <Button
            label={showReimbursed ? t.expenses.hideReimbursed : t.expenses.showReimbursed(done.length)}
            variant="secondary"
            onPress={() => setShowReimbursed((v) => !v)}
          />
        </Row>
      )}
      {showReimbursed && done.map(item)}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', gap: Spacing.two, alignItems: 'flex-start' },
  body: { flex: 1, gap: Spacing.half },
  perPayer: { marginTop: Spacing.two },
});
