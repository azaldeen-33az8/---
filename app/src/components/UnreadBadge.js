import { View } from 'react-native';
import { useLang } from '../i18n/LanguageProvider';
import { Txt } from './Txt';

/** Red number for new messages; draws nothing at 0. */
export function UnreadBadge({ count, style }) {
  const { t } = useLang();
  if (!count) return null;
  return (
    <View
      accessible
      accessibilityLabel={t('unreadCount', { count })}
      testID="unread"
      style={[{ minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center', backgroundColor: '#C62828' }, style]}
    >
      <Txt variant="caption" color="#FFFFFF" weight="bold" align="center">
        {count > 99 ? '99+' : count}
      </Txt>
    </View>
  );
}
