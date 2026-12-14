import { PollCard } from '@/components/poll-card';
import { ThemedText } from '@/components/themed-text';
import { Button, Card, Row } from '@/components/ui';
import { useT } from '@/i18n';
import { formatDate, sortAnnouncements, useOPhase, useTutorNames } from '@/store/ophase-store';

export function AnnouncementList({ editable = false }: { editable?: boolean }) {
  const { state, dispatch } = useOPhase();
  const names = useTutorNames();
  const t = useT();
  const list = sortAnnouncements(state.announcements);

  if (list.length === 0) {
    return <ThemedText themeColor="textSecondary">{t.news.none}</ThemedText>;
  }

  return list.map((a) => {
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
        <ThemedText>{a.text}</ThemedText>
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
              onPress={() => dispatch({ type: 'removeAnnouncement', announcementId: a.id })}
            />
          </Row>
        )}
      </Card>
    );
  });
}
