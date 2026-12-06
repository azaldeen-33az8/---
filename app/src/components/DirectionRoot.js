import { Platform, View } from 'react-native';
import { useLang } from '../i18n/LanguageProvider';

/**
 * Sets the layout direction for everything inside it, without I18nManager and without a reload.
 * - web: the `dir` attribute (CSS flex rows, logical margins/padding/start/end follow it)
 * - native: Yoga's `direction` style (rows, marginStart/End, start/end follow it)
 * Inside it: use flexDirection 'row' and Start/End props (marginStart, paddingEnd, start, end…);
 * they flip automatically in Arabic. Avoid left/right unless something must NOT flip.
 */
export function DirectionRoot({ style, children }) {
  const { dir } = useLang();
  if (Platform.OS === 'web') {
    return (
      <View dir={dir} style={[{ flex: 1 }, style]}>
        {children}
      </View>
    );
  }
  return <View style={[{ flex: 1, direction: dir }, style]}>{children}</View>;
}
