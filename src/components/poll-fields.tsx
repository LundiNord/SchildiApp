import { ThemedText } from '@/components/themed-text';
import { Button, Field, Row } from '@/components/ui';
import { useT } from '@/i18n';

export const MIN_POLL_OPTIONS = 2;
export const MAX_POLL_OPTIONS = 6;

export type PollDraft = { question: string; options: string[] };

export const emptyPoll = (): PollDraft => ({ question: '', options: ['', ''] });

/** The filled-in answers, and whether question and answers are enough to start the poll. */
export function pollReady(draft: PollDraft) {
  const options = draft.options.map((o) => o.trim()).filter(Boolean);
  return { question: draft.question.trim(), options, valid: !!draft.question.trim() && options.length >= MIN_POLL_OPTIONS };
}

/** Question and 2–6 answers of a new poll, for chats and news posts. */
export function PollFields({ value, onChange }: { value: PollDraft; onChange: (draft: PollDraft) => void }) {
  const t = useT();
  const setOption = (i: number, text: string) =>
    onChange({ ...value, options: value.options.map((o, j) => (j === i ? text : o)) });
  return (
    <>
      <ThemedText type="smallBold">{t.newPoll.question}</ThemedText>
      <Row>
        <Field
          placeholder={t.newPoll.questionPlaceholder}
          value={value.question}
          onChangeText={(question) => onChange({ ...value, question })}
          maxLength={200}
        />
      </Row>
      <ThemedText type="smallBold">{t.newPoll.answers}</ThemedText>
      {value.options.map((option, i) => (
        <Row key={i}>
          <Field placeholder={t.newPoll.answer(i + 1)} value={option} onChangeText={(text) => setOption(i, text)} maxLength={100} />
          {value.options.length > MIN_POLL_OPTIONS && (
            <Button
              label="✕"
              variant="secondary"
              onPress={() => onChange({ ...value, options: value.options.filter((_, j) => j !== i) })}
            />
          )}
        </Row>
      ))}
      {value.options.length < MAX_POLL_OPTIONS && (
        <Row>
          <Button
            label={t.newPoll.addAnswer}
            variant="secondary"
            onPress={() => onChange({ ...value, options: [...value.options, ''] })}
          />
        </Row>
      )}
    </>
  );
}
