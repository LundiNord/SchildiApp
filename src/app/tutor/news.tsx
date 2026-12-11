import { useState } from 'react';

import { AnnouncementList } from '@/components/announcement-list';
import { ThemedText } from '@/components/themed-text';
import { Button, Field, Row, Screen } from '@/components/ui';
import { useOPhase } from '@/store/ophase-store';

export default function TutorNewsScreen() {
  const { state, dispatch } = useOPhase();
  const [text, setText] = useState('');

  const post = () => {
    if (!text.trim()) return;
    dispatch({ type: 'addAnnouncement', text, authorId: state.meId });
    setText('');
  };

  return (
    <Screen title="Ankündigungen">
      <ThemedText type="small" themeColor="textSecondary">
        Was du hier postest, sehen die Erstis unter „Neuigkeiten“.
      </ThemedText>
      <Row>
        <Field placeholder="Neue Ankündigung…" value={text} onChangeText={setText} multiline />
      </Row>
      <Row>
        <Button label="Posten" onPress={post} disabled={!text.trim()} />
      </Row>
      <AnnouncementList editable />
    </Screen>
  );
}
