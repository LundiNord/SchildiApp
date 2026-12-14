import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AccountBox } from '@/components/account-box';
import { AnnouncementList } from '@/components/announcement-list';
import { LanguageSwitch } from '@/components/language-switch';
import { emptyPoll, PollFields, pollReady, type PollDraft } from '@/components/poll-fields';
import { PrivacyLink } from '@/components/privacy-link';
import { PushSettings } from '@/components/push-settings';
import { ThemedText } from '@/components/themed-text';
import { Button, Card, Field, Row, Screen } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useT } from '@/i18n';
import { expenseTotals, formatEuro, useIsAdmin, useMeId, useOPhase } from '@/store/ophase-store';

export default function MoreScreen() {
  const t = useT();
  return (
    <Screen title={t.tabs.more}>
      <AccountBox />
      <PushSettings />
      <LanguageSwitch />
      <AdminLink />
      <ExpensesLink />
      <Announcements />
      <Team />
      <PrivacyLink />
    </Screen>
  );
}

/** Admins manage accounts, see the Erstis' planning answers and show the sign-up QR codes. */
function AdminLink() {
  const isAdmin = useIsAdmin();
  const { state } = useOPhase();
  const t = useT();
  if (!isAdmin) return null;
  return (
    <>
      <Card onPress={() => router.push('/admin/users')}>
        <ThemedText type="smallBold">{t.screens.adminUsers}</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {t.more.adminSummary(state.tutors.length, state.erstis.length)}
        </ThemedText>
      </Card>
      <Card onPress={() => router.push('/admin/signup-qr')}>
        <ThemedText type="smallBold">{t.screens.signupQr}</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {t.more.signupQrSummary}
        </ThemedText>
      </Card>
    </>
  );
}

/** Tutors enter what they bought for the O-Phase; admins pay it back. */
function ExpensesLink() {
  const { state } = useOPhase();
  const t = useT();
  const totals = expenseTotals(state.expenses);
  return (
    <Card onPress={() => router.push('/expenses')}>
      <ThemedText type="smallBold">{t.screens.expenses}</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {state.expenses.length ? t.expenses.summary(formatEuro(totals.openCents), totals.openCount) : t.expenses.summaryEmpty}
      </ThemedText>
    </Card>
  );
}

function Announcements() {
  const { dispatch } = useOPhase();
  const meId = useMeId();
  const [text, setText] = useState('');
  const [textEn, setTextEn] = useState('');
  // A poll to post with it, if the tutor added one
  const [poll, setPoll] = useState<PollDraft>();
  const [busy, setBusy] = useState(false);
  const t = useT();
  const ready = poll ? pollReady(poll) : undefined;
  const canPost = !!text.trim() && (!ready || ready.valid) && !busy;

  const post = async () => {
    if (!canPost) return;
    setBusy(true);
    const ok = await dispatch({
      type: 'addAnnouncement',
      text,
      textEn,
      authorId: meId,
      poll: ready ? { question: ready.question, options: ready.options } : undefined,
    });
    setBusy(false);
    if (ok) {
      setText('');
      setTextEn('');
      setPoll(undefined);
    }
  };

  return (
    <>
      <ThemedText type="smallBold">{t.more.announcements}</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {t.more.announcementsHint}
      </ThemedText>
      <Row>
        <Field placeholder={t.more.newAnnouncement} value={text} onChangeText={setText} multiline />
      </Row>
      <Row>
        <Field placeholder={t.more.newAnnouncementEn} value={textEn} onChangeText={setTextEn} multiline />
      </Row>
      {poll && <PollFields value={poll} onChange={setPoll} />}
      <Row>
        <Button label={t.more.post} onPress={post} disabled={!canPost} />
        <Button
          label={poll ? t.more.withoutPoll : t.more.addPoll}
          variant="secondary"
          onPress={() => setPoll(poll ? undefined : emptyPoll())}
        />
      </Row>
      <AnnouncementList editable />
    </>
  );
}

function Team() {
  const { state } = useOPhase();
  const meId = useMeId();
  const t = useT();

  return (
    <>
      <ThemedText type="smallBold">{t.more.team}</ThemedText>
      {state.tutors.map((tutor) => {
        const leads = state.events.filter((e) => e.leadIds.includes(tutor.id)).length;
        const open = state.tasks.filter((task) => !task.done && task.assigneeIds.includes(tutor.id)).length;
        const isMe = meId === tutor.id;
        return (
          <Card key={tutor.id}>
            <View style={styles.header}>
              <View style={styles.body}>
                <ThemedText>
                  {tutor.name}
                  {isMe ? ` ${t.more.me}` : ''}
                </ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  {t.more.events(leads)} · {t.plan.openTasks(open)}
                </ThemedText>
              </View>
            </View>
          </Card>
        );
      })}
    </>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  body: { flex: 1 },
});
