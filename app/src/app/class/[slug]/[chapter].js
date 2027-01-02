// Chapter page: breadcrumb, lesson (block renderers), Downloads, Chapter Quiz, prev/next navigation.
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { getChapter, useAuth, useClasses, useFetch } from '../../../api';
import { useLang } from '../../../i18n';
import { AskCard, Button, EmptyState, ErrorState, GlassCard, Icon, Loading, ScreenContainer, Txt, focusRing } from '../../../components';
import { useTheme } from '../../../theme/ThemeProvider';
import { useLayoutMode } from '../../../hooks/useLayoutMode';
import { radius, space } from '../../../theme/tokens';
import { Lesson } from '../../../lesson/Blocks';
import { Downloads } from '../../../lesson/Downloads';
import { Video } from '../../../lesson/Video';
import { Quiz } from '../../../lesson/Quiz';

const isWeb = Platform.OS === 'web';

function Crumb({ label, onPress, current }) {
  const { colors } = useTheme();
  if (current) {
    return (
      <Txt variant="small" color="muted" numberOfLines={1} aria-current="page" style={{ flexShrink: 1 }}>
        {label}
      </Txt>
    );
  }
  return (
    <Pressable onPress={onPress} accessibilityRole="link" style={{ flexShrink: 1 }}>
      {({ hovered, focused }) => (
        <View style={[styles.crumb, focusRing(focused, colors), isWeb && { cursor: 'pointer' }]}>
          <Txt
            variant="small"
            color="accent"
            weight="semibold"
            numberOfLines={1}
            style={hovered ? { textDecorationLine: 'underline' } : null}
          >
            {label}
          </Txt>
        </View>
      )}
    </Pressable>
  );
}

function Breadcrumb({ items }) {
  const { colors } = useTheme();
  const { isRTL, t } = useLang();
  return (
    <View style={styles.breadcrumb} accessibilityRole="navigation" aria-label={t('breadcrumb')}>
      {items.map((it, i) => (
        <View key={i} style={styles.crumbWrap}>
          {i > 0 ? <Icon name="chevronRight" size={14} color={colors.muted} mirror={isRTL} strokeWidth={2} /> : null}
          <Crumb {...it} />
        </View>
      ))}
    </View>
  );
}

function ChapterNavCard({ dir, item, slug }) {
  const { t, tr, isRTL } = useLang();
  const { surfaceColors: colors } = useTheme(); // icons are inside the card
  const prev = dir === 'prev';
  if (!item) return <View style={styles.navCell} />;
  return (
    <View style={styles.navCell}>
      <GlassCard
        onPress={() => router.push(`/class/${slug}/${item.number}`)}
        accessibilityLabel={`${prev ? t('prevChapter') : t('nextChapter')}: ${tr(item.title)}`}
        accessibilityRole="link"
        padding={16}
        testID={`chapter-${dir}`}
      >
        <View style={styles.navInner}>
          {prev ? <Icon name="arrowLeft" size={22} color={colors.accent} mirror={isRTL} /> : null}
          <View style={{ flex: 1 }}>
            <Txt variant="caption" align={prev ? 'start' : 'end'}>
              {`${prev ? t('prevChapter') : t('nextChapter')} · ${t('chapter', { number: item.number })}`}
            </Txt>
            <Txt variant="label" color="heading" align={prev ? 'start' : 'end'} numberOfLines={2}>
              {tr(item.title)}
            </Txt>
          </View>
          {prev ? null : <Icon name="arrowRight" size={22} color={colors.accent} mirror={isRTL} />}
        </View>
      </GlassCard>
    </View>
  );
}

export default function ChapterScreen() {
  const { slug, chapter } = useLocalSearchParams();
  // Only positive integers are chapter numbers; anything else (abc, 0, 1.5) is a not-found page without a request.
  const validNumber = typeof chapter === 'string' && /^[1-9]\d{0,5}$/.test(chapter);
  const n = validNumber ? Number(chapter) : NaN;
  const { t, tr } = useLang();
  const { bySlug } = useClasses();
  const { user } = useAuth();
  // This component renders the title block directly on the page background (inside ScreenContainer's
  // <OnBackground>), but its own hook runs outside it — so take the on-background tokens explicitly.
  const { backgroundColors: colors } = useTheme();
  const { isDesktop, width } = useLayoutMode();
  const { data, error, loading, retry } = useFetch(
    slug && validNumber ? (signal) => getChapter(slug, n, { signal }) : null,
    [slug, n],
  );
  const ch = data && data.number === n && data.class?.slug === slug ? data : null;
  const className = ch ? tr(ch.class.name) : bySlug[slug] ? tr(bySlug[slug].name) : slug;
  const narrow = width < 600;

  const crumbs = [
    { label: t('home'), onPress: () => router.push('/') },
    { label: className, onPress: () => router.push(`/class/${slug}`) },
    { label: t('chapter', { number: chapter }), current: true },
  ];

  // 400 INVALID_PARAM (e.g. an upper-case slug) cannot be fixed by retrying: show it as not found too.
  const notFound = !validNumber || error?.notFound || error?.status === 400;

  let body;
  if (notFound) {
    body = (
      <EmptyState
        icon="alert"
        title={t('notFoundTitle')}
        message={t('notFoundText')}
        action={<Button title={className || t('back')} icon="arrowLeft" mirrorIcon variant="secondary" onPress={() => router.push(`/class/${slug}`)} />}
      />
    );
  } else if (error) body = <ErrorState error={error} onRetry={retry} />;
  else if (!ch || loading) body = <Loading />;
  else {
    body = (
      <View style={{ gap: space.xxl }}>
        <View style={styles.titleBlock}>
          <View style={styles.titleRow}>
            <View style={[styles.num, { backgroundColor: colors.accent }]}>
              <Txt variant="h3" color="onAccent" weight="bold" align="center">
                {String(ch.number).padStart(2, '0')}
              </Txt>
            </View>
            <Txt variant="eyebrow" style={{ flex: 1 }}>
              {t('chapter', { number: ch.number })}
            </Txt>
          </View>
          <Txt variant="h1" size={isDesktop ? 34 : 26} accessibilityRole="header" aria-level={1}>
            {tr(ch.title)}
          </Txt>
          {ch.summary ? (
            <Txt variant="body" color="muted" size={16}>
              {tr(ch.summary)}
            </Txt>
          ) : null}
        </View>

        <Video video={ch.video} />

        <GlassCard padding={narrow ? 16 : 32} radius={radius.xl} testID="lesson">
          <Lesson blocks={ch.blocks} classSlug={slug} />
        </GlassCard>

        <Downloads files={ch.files} stacked={narrow} />

        {user?.role === 'student' ? <AskCard slug={slug} chapter={ch.number} /> : null}

        <Quiz key={`${slug}/${ch.number}`} slug={slug} chapter={ch.number} />

        {ch.prev || ch.next ? (
          <View style={[styles.nav, narrow && { flexDirection: 'column' }]}>
            {ch.prev || !narrow ? <ChapterNavCard dir="prev" item={ch.prev} slug={slug} /> : null}
            {ch.next || !narrow ? <ChapterNavCard dir="next" item={ch.next} slug={slug} /> : null}
          </View>
        ) : null}
      </View>
    );
  }

  return (
    <ScreenContainer maxWidth={880}>
      <Breadcrumb items={crumbs} />
      {body}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  breadcrumb: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginBottom: space.xl },
  crumbWrap: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 },
  crumb: { minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 2, borderRadius: 6 },
  titleBlock: { gap: space.sm },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  num: { minWidth: 40, height: 40, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  nav: { flexDirection: 'row', gap: space.lg },
  navCell: { flexGrow: 1, flexBasis: 0 },
  navInner: { flexDirection: 'row', alignItems: 'center', gap: space.md },
});
