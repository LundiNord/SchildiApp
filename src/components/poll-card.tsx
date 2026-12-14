import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button, Row } from '@/components/ui';
import { Accent, Spacing } from '@/constants/theme';
import type { Poll } from '@/data/types';
import { useTheme } from '@/hooks/use-theme';
import { useT } from '@/i18n';
import { formatDate, useOPhase, usePersonNames } from '@/store/ophase-store';

/**
 * A poll in the chat timeline or under a news post. Tap an option to vote or change your vote; your choice is marked.
 * Votes are anonymous: everyone sees only the totals, which the server counts.
 */
export function PollCard({ poll }: { poll: Poll }) {
  const { state, auth, dispatch } = useOPhase();
  const names = usePersonNames();
  const theme = useTheme();
  const t = useT();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const myVote = state.pollVotes.find((v) => v.pollId === poll.id)?.option;
  const canVote = !!auth && !poll.closed;
  const canManage = !!auth && (poll.createdBy === auth.id || auth.role === 'admin');
  const total = poll.counts.reduce((a, b) => a + b, 0);

  return (
    <View style={[styles.card, { backgroundColor: theme.backgroundElement, borderColor: Accent }]}>
      <ThemedText type="small" themeColor="textSecondary">
        {t.poll.header(poll.createdBy ? names.get(poll.createdBy) : undefined)} · {formatDate(poll.createdAt)}
        {poll.closed ? ` · ${t.poll.closed}` : ''}
      </ThemedText>
      <ThemedText type="smallBold">{poll.question}</ThemedText>

      {poll.options.map((option, i) => {
        const count = poll.counts[i] ?? 0;
        const share = total ? count / total : 0;
        const mine = myVote === i;
        return (
          <Pressable
            key={i}
            disabled={!canVote}
            onPress={() => dispatch(mine ? { type: 'retractVote', pollId: poll.id } : { type: 'vote', pollId: poll.id, option: i })}
            accessibilityRole="button"
            accessibilityState={{ selected: mine, disabled: !canVote }}
            accessibilityLabel={`${option}, ${t.poll.votes(count)}${mine ? `, ${t.poll.yourChoice}` : ''}`}
            style={({ pressed }) => [
              styles.option,
              { backgroundColor: theme.backgroundSelected, borderColor: mine ? Accent : 'transparent' },
              pressed && styles.pressed,
            ]}>
            <View style={[styles.bar, { width: `${Math.round(share * 100)}%`, backgroundColor: Accent }]} />
            <View style={styles.optionText}>
              <ThemedText type="small" style={styles.flex}>
                {mine ? '✓ ' : ''}
                {option}
              </ThemedText>
              <ThemedText type="small">
                {count} · {Math.round(share * 100)} %
              </ThemedText>
            </View>
          </Pressable>
        );
      })}

      <ThemedText type="small" themeColor="textSecondary">
        {t.poll.votes(poll.voters)} · {t.poll.anonymous}
        {canVote ? ` · ${myVote !== undefined ? t.poll.tapToRetract : t.poll.tapToVote}` : ''}
      </ThemedText>
      {/* News polls are visible without an account */}
      {!auth && !poll.closed && (
        <ThemedText type="small" themeColor="textSecondary">
          {t.errors.loginToVote}
        </ThemedText>
      )}

      {canManage && !confirmDelete && (
        <Row>
          {!poll.closed && (
            <Button label={t.poll.close} variant="secondary" onPress={() => dispatch({ type: 'closePoll', pollId: poll.id })} />
          )}
          <Button label={t.common.delete} variant="secondary" onPress={() => setConfirmDelete(true)} />
        </Row>
      )}
      {confirmDelete && (
        <Row>
          <Button label={t.poll.delete} variant="danger" onPress={() => dispatch({ type: 'removePoll', pollId: poll.id })} />
          <Button label={t.common.cancel} variant="secondary" onPress={() => setConfirmDelete(false)} />
        </Row>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: Spacing.three, borderLeftWidth: 4, padding: Spacing.three, gap: Spacing.two },
  option: { borderRadius: Spacing.two, borderWidth: 2, overflow: 'hidden', minHeight: 40, justifyContent: 'center' },
  bar: { position: 'absolute', left: 0, top: 0, bottom: 0, opacity: 0.25 },
  optionText: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, paddingHorizontal: Spacing.three, paddingVertical: Spacing.two },
  flex: { flex: 1 },
  pressed: { opacity: 0.7 },
});
