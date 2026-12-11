// Class page: header (icon + bilingual name) and a responsive grid of chapter cards.
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { getClass, useClasses, useFetch } from '../../api';
import { useLang } from '../../i18n';
import { Badge, Button, EmptyState, ErrorState, GlassCard, Icon, Loading, ScreenContainer, Txt } from '../../components';
import { useTheme } from '../../theme/ThemeProvider';
import { useLayoutMode } from '../../hooks/useLayoutMode';
import { radius, space } from '../../theme/tokens';

function ClassHeader({ icon, name, count }) {
  const { colors } = useTheme();
  const { t } = useLang();
  const { isDesktop } = useLayoutMode();
  const size = isDesktop ? 64 : 52;
  return (
    <View style={styles.header}>
      <View style={[styles.headerIcon, { width: size, height: size, backgroundColor: colors.accentSoft, borderColor: colors.accentLine }]}>
        <Icon name={icon} size={Math.round(size * 0.55)} color={colors.accent} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Txt variant="eyebrow">{t('dept')}</Txt>
        <Txt variant="h1" size={isDesktop ? 34 : 26} accessibilityRole="header" aria-level={1}>
          {name}
        </Txt>
        {count != null ? (
          <Txt variant="muted">{t('chapterCount', { count })}</Txt>
        ) : null}
      </View>
    </View>
  );
}

function ChapterCard({ slug, chapter, width }) {
  const { t, tr, isRTL } = useLang();
  const { surfaceColors: colors } = useTheme(); // everything below is inside the card
  const title = tr(chapter.title);
  const files = chapter.files || {};
  const fileBadges = [
    files.pptx && { key: 'pptx', label: t('pptxShort'), icon: 'slides' },
    files.pdfEn && { key: 'pdfEn', label: t('pdfEnShort'), icon: 'file' },
    files.pdfAr && { key: 'pdfAr', label: t('pdfArShort'), icon: 'file' },
  ].filter(Boolean);
  return (
    <View style={{ width }}>
      <GlassCard
        onPress={() => router.push(`/class/${slug}/${chapter.number}`)}
        accessibilityLabel={t('openChapter', { number: chapter.number, title })}
        accessibilityRole="link"
        style={styles.card}
        testID={`chapter-card-${chapter.number}`}
      >
        <View style={styles.cardTop}>
          <View style={[styles.numBadge, { backgroundColor: colors.accent }]}>
            <Txt variant="h3" color="onAccent" weight="bold" align="center" size={18}>
              {String(chapter.number).padStart(2, '0')}
            </Txt>
          </View>
          <Txt variant="caption" style={{ flex: 1 }}>
            {t('chapter', { number: chapter.number })}
          </Txt>
          <Icon name="arrowRight" size={20} color={colors.accent} mirror={isRTL} />
        </View>
        <Txt variant="h3" size={19} style={{ marginTop: space.md }}>
          {title}
        </Txt>
        <Txt variant="small" color="muted" numberOfLines={4} style={{ marginTop: space.xs, flexGrow: 1 }}>
          {tr(chapter.summary)}
        </Txt>
        <View style={[styles.meta, { borderTopColor: colors.glassLine }]}>
          <Badge label={t('questions', { count: chapter.questionCount ?? 0 })} tone="neutral" icon="quiz" />
          {fileBadges.map((b) => (
            <Badge key={b.key} label={b.label} tone="accent" icon={b.icon} />
          ))}
        </View>
      </GlassCard>
    </View>
  );
}

function Grid({ slug, chapters }) {
  const [w, setW] = useState(0);
  const gap = space.lg;
  const cols = w >= 960 ? 3 : w >= 600 ? 2 : 1;
  const cardW = w ? Math.floor((w - gap * (cols - 1)) / cols) : '100%';
  return (
    <View style={[styles.grid, { gap }]} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      {chapters.map((c) => (
        <ChapterCard key={c.number} slug={slug} chapter={c} width={cardW} />
      ))}
    </View>
  );
}

export default function ClassScreen() {
  const { slug } = useLocalSearchParams();
  const { bySlug } = useClasses();
  const { tr, t } = useLang();
  const { data, error, loading, retry } = useFetch(slug ? (signal) => getClass(slug, { signal }) : null, [slug]);
  const known = bySlug[slug];
  const cls = data && data.slug === slug ? data : null;
  const name = cls ? tr(cls.name) : known ? tr(known.name) : '';
  const icon = cls?.icon || known?.icon || 'book';
  const chapters = cls?.chapters || [];

  return (
    <ScreenContainer>
      {name ? <ClassHeader icon={icon} name={name} count={cls ? chapters.length : null} /> : null}
      {error?.notFound || error?.status === 400 ? (
        <EmptyState
          icon="alert"
          title={t('notFoundTitle')}
          message={t('notFoundText')}
          action={<Button title={t('goHome')} icon="home" variant="secondary" onPress={() => router.replace('/')} />}
        />
      ) : error ? (
        <ErrorState error={error} onRetry={retry} />
      ) : !cls || loading ? (
        <Loading />
      ) : chapters.length === 0 ? (
        <EmptyState icon={icon} title={t('emptyTitle')} message={t('noChapters')} />
      ) : (
        <Grid slug={slug} chapters={chapters} />
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: space.lg, marginBottom: space.xl },
  headerIcon: { borderRadius: radius.lg, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'stretch' },
  card: { flex: 1, minHeight: 230 },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  numBadge: { minWidth: 44, height: 44, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  meta: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: space.lg, paddingTop: space.md, borderTopWidth: 1 },
});
