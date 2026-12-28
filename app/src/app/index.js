import { Pressable, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useTheme } from '../theme/ThemeProvider';
import { useLang } from '../i18n/LanguageProvider';
import { useLayoutMode } from '../hooks/useLayoutMode';
import { useAuth } from '../api';
import { Button, GlassCard, Icon, ScreenContainer, Txt, useDrawer } from '../components';
import { LoopDiagram } from '../components/LoopDiagram';

const clamp = (min, v, max) => Math.max(min, Math.min(max, v));

function Steps({ items }) {
  const { colors } = useTheme();
  const { isRTL } = useLang();
  return (
    <View style={styles.steps}>
      {items.map((label, i) => (
        <View key={label} style={styles.stepWrap}>
          {i > 0 ? <Icon name="arrowRight" size={14} color={colors.muted} strokeWidth={2} mirror={isRTL} /> : null}
          <View style={[styles.step, { borderColor: colors.glassLine, backgroundColor: colors.chip }]}>
            <Txt variant="small" size={13}>
              {label}
            </Txt>
          </View>
        </View>
      ))}
    </View>
  );
}

function TileIcon({ name, size = 48 }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.tileIcon, { width: size, height: size, backgroundColor: colors.accentSoft, borderColor: colors.accentLine }]}>
      <Icon name={name} size={Math.round(size * 0.58)} color={colors.accent} />
    </View>
  );
}

function Tile({ icon, title, children, sizes, compact, style }) {
  const heading = (
    <Txt variant="h2" size={sizes.tileTitle} style={compact ? { flex: 1 } : null}>
      {title}
    </Txt>
  );
  return (
    <GlassCard padding={sizes.pad} style={[styles.tile, style]}>
      {compact ? (
        <View style={styles.tileHead}>
          <TileIcon name={icon} size={40} />
          {heading}
        </View>
      ) : (
        <>
          <TileIcon name={icon} />
          {heading}
        </>
      )}
      {children}
    </GlassCard>
  );
}

function Example({ text, size }) {
  const { t } = useLang();
  return (
    <Txt variant="muted" size={size} style={{ marginTop: 'auto' }}>
      <Txt variant="muted" size={size} color="text" weight="semibold">
        {t('example')}
      </Txt>{' '}
      {text}
    </Txt>
  );
}

export default function Landing() {
  const { t } = useLang();
  const { width, height, isDesktop } = useLayoutMode();
  const { openDrawer } = useDrawer();
  const { user, canStudy, ready } = useAuth();
  const router = useRouter();

  // One-screen layout on desktop: sizes follow the viewport height (like the prototype's clamp(…vh…)).
  const h = isDesktop ? height : 700; // phones: compact fixed scale (may scroll a little)
  const sizes = {
    h1: clamp(28, h * 0.044, 46),
    lead: clamp(15, h * 0.02, 18),
    tileTitle: clamp(18, h * 0.024, 22),
    body: clamp(13.5, h * 0.0175, 15.5),
    pad: clamp(16, h * 0.026, 24),
    gapLead: clamp(18, h * 0.035, 34),
    gapCta: clamp(16, h * 0.03, 30),
  };
  const cols = isDesktop ? 3 : width >= 600 ? 2 : 1;

  const tiles = [
    <Tile key="ai" icon="network" title={t('aiT')} sizes={sizes} compact={!isDesktop}>
      <Txt size={sizes.body}>{t('aiP')}</Txt>
      <Steps items={[t('aiS1'), t('aiS2'), t('aiS3')]} />
      <Example text={t('aiEx')} size={13} />
    </Tile>,
    <Tile key="ro" icon="robot" title={t('roT')} sizes={sizes} compact={!isDesktop}>
      <Txt size={sizes.body}>{t('roP')}</Txt>
      <Steps items={[t('roS1'), t('roS2'), t('roS3')]} />
      <Example text={t('roEx')} size={13} />
    </Tile>,
    <Tile key="to" icon="loop" title={t('toT')} sizes={sizes} compact={!isDesktop}>
      <LoopDiagram maxHeight={isDesktop ? clamp(110, h * 0.17, 150) : 112} />
      <Txt size={sizes.body}>{t('toP')}</Txt>
    </Tile>,
  ];

  return (
    <ScreenContainer center={isDesktop}>
      <Txt variant="eyebrow" size={14}>
        {t('eyebrow')}
      </Txt>
      <Txt variant="h1" size={sizes.h1} accessibilityRole="header" aria-level={1} style={{ marginTop: 8, marginBottom: 10 }}>
        {t('h1')}
      </Txt>
      <Txt size={sizes.lead} style={{ maxWidth: 760, marginBottom: sizes.gapLead }}>
        {t('lead')}
      </Txt>

      <View style={[styles.tiles, { gap: isDesktop ? 18 : 12 }]}>
        {tiles.map((tile, i) => (
          <View
            key={tile.key}
            style={{
              flexBasis: cols === 1 || (cols === 2 && i === 2) ? '100%' : cols === 2 ? '47%' : '30%',
              flexGrow: 1,
              minWidth: 0,
            }}
          >
            {tile}
          </View>
        ))}
      </View>

      {canStudy ? (
        <Pressable
          onPress={isDesktop ? undefined : openDrawer}
          disabled={isDesktop}
          accessibilityRole={isDesktop ? undefined : 'button'}
          style={[styles.cta, { marginTop: sizes.gapCta }]}
        >
          <Txt variant="label" color="accent" weight="bold">
            {t('ctaB')}
          </Txt>
          <Txt variant="body" color="muted" style={{ flexShrink: 1 }}>
            {isDesktop ? t('cta') : t('ctaMobile')}
          </Txt>
        </Pressable>
      ) : ready ? (
        <View style={[styles.cta, { marginTop: sizes.gapCta }]}>
          <Button title={t(user ? 'choosePassword' : 'login')} icon="lock" onPress={() => router.push(user ? '/account' : '/login')} testID="landing-login" />
          <Txt variant="body" color="muted" style={{ flexShrink: 1 }}>
            {t(user ? 'choosePasswordText' : 'landingLoginText')}
          </Txt>
        </View>
      ) : null}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  tiles: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'stretch' },
  tile: { flex: 1, gap: 10 },
  tileHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  tileIcon: { borderRadius: 14, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  steps: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginTop: 2 },
  stepWrap: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  step: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 9, paddingVertical: 3 },
  cta: { flexDirection: 'row', alignItems: 'center', gap: 12, flexWrap: 'wrap', minHeight: 44 },
});
