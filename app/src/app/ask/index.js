// Beside the chat list while no chat is open (wide screens only).
import { View } from 'react-native';
import { useAuth } from '../../api';
import { Logo, Txt } from '../../components';
import { useLang } from '../../i18n';

export default function NoChat() {
  const { t } = useLang();
  const { user } = useAuth();
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24 }}>
      <Logo size={84} variant="emblem" />
      <Txt color="muted" align="center">{t(user.role === 'admin' ? 'askOpenAdmin' : 'askOpen')}</Txt>
    </View>
  );
}
