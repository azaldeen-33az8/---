import { router } from 'expo-router';
import { useT } from '../i18n';
import { Button, EmptyState, ScreenContainer } from '../components';

export default function NotFound() {
  const t = useT();
  return (
    <ScreenContainer center>
      <EmptyState
        icon="alert"
        title={t('notFoundTitle')}
        message={t('notFoundText')}
        action={<Button title={t('goHome')} icon="home" onPress={() => router.replace('/')} />}
      />
    </ScreenContainer>
  );
}
