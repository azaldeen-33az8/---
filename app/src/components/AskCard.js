import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useLang } from '../i18n/LanguageProvider';
import { radius, space } from '../theme/tokens';
import { Button, GlassCard } from './primitives';
import { Logo } from './SidePanel';
import { Txt } from './Txt';

/** Under every lecture: opens "Ask me" with this lecture already attached. */
export function AskCard({ slug, chapter }) {
  const { t } = useLang();
  const router = useRouter();
  return (
    <GlassCard radius={radius.xl} testID="ask-card">
      <View style={styles.row}>
        <Logo size={52} variant="emblem" />
        <View style={styles.text}>
          <Txt variant="h3" accessibilityRole="header" aria-level={2}>{t('askLectureTitle')}</Txt>
          <Txt variant="body" color="muted">{t('askLectureText')}</Txt>
        </View>
        <Button icon="chat" title={t('askLectureButton')} onPress={() => router.push({ pathname: '/ask/new', params: { class: slug, chapter } })} testID="ask-lecture" />
      </View>
    </GlassCard>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.lg },
  text: { flexGrow: 1, flexBasis: 220, flexShrink: 1, gap: 2 },
});
