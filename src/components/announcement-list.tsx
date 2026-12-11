import { ThemedText } from '@/components/themed-text';
import { Button, Card, Row } from '@/components/ui';
import { formatDate, sortAnnouncements, useOPhase, useTutorNames } from '@/store/ophase-store';

export function AnnouncementList({ editable = false }: { editable?: boolean }) {
  const { state, dispatch } = useOPhase();
  const names = useTutorNames();
  const list = sortAnnouncements(state.announcements);

  if (list.length === 0) {
    return <ThemedText themeColor="textSecondary">Noch keine Neuigkeiten.</ThemedText>;
  }

  return list.map((a) => {
    const meta = [a.pinned && '📌 Angepinnt', formatDate(a.createdAt), a.authorName ?? (a.authorId && names.get(a.authorId))]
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
        {editable && (
          <Row>
            <Button
              label={a.pinned ? 'Lösen' : 'Anpinnen'}
              variant="secondary"
              onPress={() => dispatch({ type: 'togglePin', announcementId: a.id })}
            />
            <Button
              label="Löschen"
              variant="danger"
              onPress={() => dispatch({ type: 'removeAnnouncement', announcementId: a.id })}
            />
          </Row>
        )}
      </Card>
    );
  });
}
