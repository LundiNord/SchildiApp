import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button, Row } from '@/components/ui';
import { Accent, Spacing } from '@/constants/theme';
import type { Poll } from '@/data/types';
import { useTheme } from '@/hooks/use-theme';
import { formatDate, useOPhase, usePersonNames } from '@/store/ophase-store';

/**
 * A poll in the chat timeline. Tap an option to vote or change your vote; your choice is marked.
 * Votes are anonymous: everyone sees only the totals, which the server counts.
 */
export function PollCard({ poll }: { poll: Poll }) {
  const { state, auth, dispatch } = useOPhase();
  const names = usePersonNames();
  const theme = useTheme();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const myVote = state.pollVotes.find((v) => v.pollId === poll.id)?.option;
  const canVote = !!auth && !poll.closed;
  const canManage = !!auth && (poll.createdBy === auth.id || auth.role === 'admin');
  const total = poll.counts.reduce((a, b) => a + b, 0);

  return (
    <View style={[styles.card, { backgroundColor: theme.backgroundElement, borderColor: Accent }]}>
      <ThemedText type="small" themeColor="textSecondary">
        📊 Umfrage{poll.createdBy && names.get(poll.createdBy) ? ` von ${names.get(poll.createdBy)}` : ''} ·{' '}
        {formatDate(poll.createdAt)}
        {poll.closed ? ' · geschlossen' : ''}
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
            accessibilityLabel={`${option}, ${count} Stimme${count === 1 ? '' : 'n'}${mine ? ', deine Wahl' : ''}`}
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
        {poll.voters} Stimme{poll.voters === 1 ? '' : 'n'} · anonym
        {canVote ? (myVote !== undefined ? ' · nochmal tippen zum Zurückziehen' : ' · tippe zum Abstimmen') : ''}
      </ThemedText>

      {canManage && !confirmDelete && (
        <Row>
          {!poll.closed && (
            <Button label="Schließen" variant="secondary" onPress={() => dispatch({ type: 'closePoll', pollId: poll.id })} />
          )}
          <Button label="Löschen" variant="secondary" onPress={() => setConfirmDelete(true)} />
        </Row>
      )}
      {confirmDelete && (
        <Row>
          <Button label="Umfrage löschen" variant="danger" onPress={() => dispatch({ type: 'removePoll', pollId: poll.id })} />
          <Button label="Abbrechen" variant="secondary" onPress={() => setConfirmDelete(false)} />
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
