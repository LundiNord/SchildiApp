import * as ImagePicker from 'expo-image-picker';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Linking } from 'react-native';

import { getPb } from '@/backend/pb';
import { expenseReceiptUrl } from '@/backend/remote';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { ThemedText } from '@/components/themed-text';
import { Button, Chip, Field, Row, Screen } from '@/components/ui';
import { isStaff, type Expense } from '@/data/types';
import { useI18n } from '@/i18n';
import {
  formatDay,
  parseDay,
  parseEuro,
  todayIso,
  useIsAdmin,
  useMeId,
  useOPhase,
  type ReceiptFile,
} from '@/store/ophase-store';

/** New expense (id "new") or an existing one: the payer edits it until it's paid back. */
export default function ExpenseScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { state, ready, auth } = useOPhase();
  const { t } = useI18n();
  if (!ready) return null;
  if (!isStaff(auth?.role)) {
    return (
      <Screen title={t.screens.expense} inTabs={false}>
        <ThemedText>{t.expenses.onlyStaff}</ThemedText>
      </Screen>
    );
  }
  if (id === 'new') return <ExpenseForm />;
  const expense = state.expenses.find((e) => e.id === id);
  if (!expense) {
    return (
      <Screen title={t.screens.expense} inTabs={false}>
        <ThemedText>{t.expenses.notFound}</ThemedText>
        <Row>
          <Button label={t.common.back} variant="secondary" onPress={() => router.back()} />
        </Row>
      </Screen>
    );
  }
  return <ExpenseForm key={expense.id} expense={expense} />;
}

function ExpenseForm({ expense }: { expense?: Expense }) {
  const { state, dispatch } = useOPhase();
  const meId = useMeId();
  const isAdmin = useIsAdmin();
  const { lang, t } = useI18n();
  const euro = (cents: number) => {
    const text = (cents / 100).toFixed(2);
    return lang === 'de' ? text.replace('.', ',') : text;
  };
  // German users type 12.10.2026; the English form takes 2026-10-12 (both are read either way)
  const dayText = (day: string) => (lang === 'de' ? formatDay(day, 'de-DE') : day);

  const [title, setTitle] = useState(expense?.title ?? '');
  const [amount, setAmount] = useState(expense ? euro(expense.amountCents) : '');
  const [date, setDate] = useState(dayText(expense?.date ?? todayIso()));
  const [shop, setShop] = useState(expense?.shop ?? '');
  const [eventId, setEventId] = useState(expense?.eventId);
  const [note, setNote] = useState(expense?.note ?? '');
  const [receipt, setReceipt] = useState<ReceiptFile>();
  const [removeReceipt, setRemoveReceipt] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [hint, setHint] = useState<string>();

  // The payer may change it until it's paid back; admins always
  const own = !expense || expense.userId === meId;
  const editable = isAdmin || (own && !expense?.reimbursed);
  const amountCents = parseEuro(amount);
  const day = parseDay(date);
  const valid = !!title.trim() && !!amountCents && !!day;
  const hasStoredReceipt = !!expense?.receipt && !removeReceipt;

  const pick = async (camera: boolean) => {
    setHint(undefined);
    if (camera) {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        setHint(t.expenses.cameraDenied);
        return;
      }
    }
    const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.6 };
    const result = camera ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
    const asset = result.canceled ? undefined : result.assets[0];
    if (!asset) return;
    const mimeType = asset.mimeType ?? 'image/jpeg';
    const ext = mimeType.split('/')[1]?.replace('jpeg', 'jpg') ?? 'jpg';
    setReceipt({ uri: asset.uri, name: asset.fileName ?? `bon.${ext}`, mimeType, file: asset.file });
  };

  const openReceipt = async () => {
    if (!expense) return;
    const pb = getPb();
    const token = await pb.files.getToken().catch(() => '');
    const url = expenseReceiptUrl(pb, expense, token);
    if (url) Linking.openURL(url);
  };

  const save = async () => {
    if (!valid || !amountCents || !day) return;
    setBusy(true);
    const ok = await dispatch({
      type: 'saveExpense',
      expenseId: expense?.id,
      expense: { title, shop, amountCents, date: day, eventId, note },
      receipt,
      removeReceipt,
    });
    setBusy(false);
    if (ok) router.back();
  };

  const remove = async () => {
    if (!expense) return;
    setBusy(true);
    const ok = await dispatch({ type: 'removeExpense', expenseId: expense.id });
    setBusy(false);
    setConfirmDelete(false);
    if (ok) router.back();
  };

  const screenTitle = expense ? expense.title : t.expenses.add;
  return (
    <Screen title={screenTitle} inTabs={false}>
      <Stack.Screen options={{ title: screenTitle }} />
      {expense && isAdmin && !own && (
        <ThemedText type="small" themeColor="textSecondary">
          {expense.payerName}
        </ThemedText>
      )}
      {expense?.reimbursed && !isAdmin && <ThemedText type="small">{t.expenses.locked}</ThemedText>}

      <ThemedText type="smallBold">{t.expenses.title}</ThemedText>
      <Row>
        <Field value={title} onChangeText={setTitle} placeholder={t.expenses.titlePlaceholder} editable={editable} maxLength={200} />
      </Row>
      <ThemedText type="smallBold">{t.expenses.amount}</ThemedText>
      <Row>
        <Field
          value={amount}
          onChangeText={setAmount}
          placeholder={t.expenses.amountPlaceholder}
          keyboardType="decimal-pad"
          editable={editable}
        />
      </Row>
      <ThemedText type="smallBold">{t.expenses.date}</ThemedText>
      <Row>
        <Field
          value={date}
          onChangeText={setDate}
          placeholder={t.expenses.datePlaceholder}
          keyboardType="numbers-and-punctuation"
          editable={editable}
        />
      </Row>
      <ThemedText type="smallBold">{t.expenses.shop}</ThemedText>
      <Row>
        <Field value={shop} onChangeText={setShop} placeholder={t.expenses.shopPlaceholder} editable={editable} maxLength={100} />
      </Row>

      {state.events.length > 0 && (
        <>
          <ThemedText type="smallBold">{t.expenses.event}</ThemedText>
          <Row>
            <Chip label={t.expenses.noEvent} selected={!eventId} onPress={editable ? () => setEventId(undefined) : undefined} />
            {state.events.map((e) => (
              <Chip key={e.id} label={e.title} selected={eventId === e.id} onPress={editable ? () => setEventId(e.id) : undefined} />
            ))}
          </Row>
        </>
      )}

      <ThemedText type="smallBold">{t.expenses.note}</ThemedText>
      <Row>
        <Field value={note} onChangeText={setNote} placeholder={t.expenses.notePlaceholder} multiline editable={editable} maxLength={1000} />
      </Row>

      <ThemedText type="smallBold">{t.expenses.receipt}</ThemedText>
      {receipt && <ThemedText type="small">{t.expenses.receiptPicked}</ThemedText>}
      {!receipt && hasStoredReceipt && <ThemedText type="small">{t.expenses.receiptStored}</ThemedText>}
      <Row>
        {hasStoredReceipt && !receipt && <Button label={t.expenses.showReceipt} variant="secondary" onPress={openReceipt} />}
        {editable && <Button label={t.expenses.takePhoto} variant="secondary" onPress={() => pick(true)} />}
        {editable && <Button label={t.expenses.pickPhoto} variant="secondary" onPress={() => pick(false)} />}
        {editable && (receipt || hasStoredReceipt) && (
          <Button
            label={t.expenses.removeReceipt}
            variant="secondary"
            onPress={() => {
              setReceipt(undefined);
              if (expense?.receipt) setRemoveReceipt(true);
            }}
          />
        )}
      </Row>
      {hint && <ThemedText type="small">{hint}</ThemedText>}

      {editable && (
        <>
          {!valid && (title || amount) ? (
            <ThemedText type="small" themeColor="textSecondary">
              {t.expenses.invalid}
            </ThemedText>
          ) : null}
          <Row>
            <Button label={busy ? t.common.saving : t.common.save} onPress={save} disabled={!valid || busy} />
            {expense && <Button label={t.common.delete} variant="danger" onPress={() => setConfirmDelete(true)} disabled={busy} />}
          </Row>
        </>
      )}

      <ConfirmDialog
        visible={confirmDelete}
        title={t.expenses.deleteTitle}
        message={t.expenses.deleteMessage(expense?.title ?? '')}
        confirmLabel={t.common.yesDelete}
        busy={busy}
        onConfirm={remove}
        onCancel={() => setConfirmDelete(false)}
      />
    </Screen>
  );
}
