import { StyleSheet, View } from 'react-native';
import { Icon, Txt } from '../components';
import { useLang } from '../i18n';
import { useTheme } from '../theme/ThemeProvider';
import { fileUrl } from '../api';
import { space } from '../theme/tokens';

/** URL of a chapter's explainer-video page (narrated HTML player) in the current language, or null. */
export function videoSrc(video, lang) {
  const url = fileUrl(video);
  return url ? `${url}?lang=${lang === 'ar' ? 'ar' : 'en'}` : null;
}

export function VideoHeading() {
  const { t } = useLang();
  const { colors } = useTheme();
  return (
    <View style={styles.head}>
      <Icon name="video" size={22} color={colors.accent} strokeWidth={1.9} />
      <Txt variant="h2" accessibilityRole="header" aria-level={2}>
        {t('video')}
      </Txt>
    </View>
  );
}

export const styles = StyleSheet.create({
  wrap: { gap: space.md },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
});
