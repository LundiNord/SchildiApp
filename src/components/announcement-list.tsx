import { useState } from 'react';

import { ConfirmDialog } from '@/components/confirm-dialog';
import { PollCard } from '@/components/poll-card';
import { ThemedText } from '@/components/themed-text';
import { Button, Card, Row } from '@/components/ui';
import { useI18n } from '@/i18n';
import { announcementText, formatDate, sortAnnouncements, useOPhase, useTutorNames } from '@/store/ophase-store';

export function AnnouncementList({ editable = false }: { editable?: boolean }) {
  const { state, dispatch } = useOPhase();
  const names = useTutorNames();
  const { t, lang } = useI18n();
  const list = sortAnnouncements(state.announcements);
  // The announcement waiting for "Yes, delete"
  const [deleting, setDeleting] = useState<string>();
  const [busy, setBusy] = useState(false);

  const remove = async () => {
    if (!deleting) return;
    setBusy(true);
    await dispatch({ type: 'removeAnnouncement', announcementId: deleting });
    setBusy(false);
    setDeleting(undefined);
  };

  if (list.length === 0) {
    return <ThemedText themeColor="textSecondary">{t.news.none}</ThemedText>;
  }

  const cards = list.map((a) => {
    const shown = announcementText(a, lang);
    // Tutors also see the other language's version of a post, to check what Erstis get
    const other = lang === 'en' ? (shown === a.text ? undefined : a.text) : a.textEn?.trim();
    const meta = [a.pinned && t.news.pinned, formatDate(a.createdAt), a.authorName ?? (a.authorId && names.get(a.authorId))]
      .filter(Boolean)
      .join(' · ');
    return (
      <Card key={a.id}>
        {!!meta && (
          <ThemedText type="small" themeColor="textSecondary">
            {meta}
          </ThemedText>
        )}
        <ThemedText>{shown}</ThemedText>
        {editable && !!other && (
          <ThemedText type="small" themeColor="textSecondary">
            {t.news.otherLanguage} {other}
          </ThemedText>
        )}
        {state.polls
          .filter((p) => p.announcementId === a.id)
          .map((p) => (
            <PollCard key={p.id} poll={p} />
          ))}
        {editable && (
          <Row>
            <Button
              label={a.pinned ? t.news.unpin : t.news.pin}
              variant="secondary"
              onPress={() => dispatch({ type: 'togglePin', announcementId: a.id })}
            />
            <Button
              label={t.common.delete}
              variant="danger"
              onPress={() => setDeleting(a.id)}
            />
          </Row>
        )}
      </Card>
    );
  });

  return (
    <>
      {cards}
      <ConfirmDialog
        visible={!!deleting}
        title={t.news.deleteTitle}
        message={t.news.deleteConfirm}
        confirmLabel={t.common.yesDelete}
        busy={busy}
        onConfirm={remove}
        onCancel={() => setDeleting(undefined)}
      />
    </>
  );
}
