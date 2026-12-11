import { router } from 'expo-router';

import { Button, Row } from '@/components/ui';
import { useOPhase } from '@/store/ophase-store';

export function RoleSwitch() {
  const { state, dispatch } = useOPhase();
  const other = state.role === 'tutor' ? 'ersti' : 'tutor';
  return (
    <Row>
      <Button
        label={other === 'tutor' ? 'Zur Tutor:innen-Ansicht' : 'Zur Ersti-Ansicht'}
        variant="secondary"
        onPress={() => {
          dispatch({ type: 'setRole', role: other });
          router.replace(other === 'tutor' ? '/tutor' : '/ersti');
        }}
      />
    </Row>
  );
}
