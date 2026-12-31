import { useCallback, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { OnBackground, Surface, useTheme } from '../theme/ThemeProvider';
import { useLang } from '../i18n/LanguageProvider';
import { useLayoutMode } from '../hooks/useLayoutMode';
import { useAuth } from '../api';
import { Button, Icon, LoginPanel, Txt, useDrawer } from '../components';
import { RobotArm } from '../components/RobotArm';

const MONO = Platform.OS === 'web' ? 'Consolas, Menlo, "Courier New", monospace' : 'monospace';
const STEPS = ['sense', 'think', 'act'];
const IDEAS = ['bits', 'code', 'force', 'math', 'lang', 'law'];
const STORY = ['khwarizmi', 'jazari', 'turing', 'unimate', 'deepblue', 'chatgpt'];

// Only paths inside the app: "//evil.com" and "https:" are ignored.
const safeNext = (n) => (typeof n === 'string' && /^\/(?![/\\])/.test(n) && !n.startsWith('/login') ? n : '/');

/** Full-width section. surface: on a dark glass band, otherwise straight on the page background. */
function Band({ surface = false, children, style }) {
  const { surfaceColors } = useTheme();
  const { isDesktop, width } = useLayoutMode();
  const Colors = surface ? Surface : OnBackground;
  return (
    <View style={[{ paddingHorizontal: isDesktop ? Math.max(32, width * 0.045) : 20, paddingVertical: isDesktop ? 72 : 44 }, surface && { backgroundColor: surfaceColors.glass }, style]}>
      <View style={styles.inner}>
        <Colors>{children}</Colors>
      </View>
    </View>
  );
}

function Heading({ children, size }) {
  return (
    <Txt variant="h2" size={size} accessibilityRole="header" aria-level={2} style={{ maxWidth: 760 }}>
      {children}
    </Txt>
  );
}

/** Sense / Think / Act: choosing one lights up that part of the arm and explains it. */
function StepPicker({ active, onChange }) {
  const { colors } = useTheme();
  const { t, isRTL } = useLang();
  return (
    <View style={{ gap: 12 }}>
      <View style={styles.steps}>
        {STEPS.map((s, i) => {
          const on = s === active;
          return (
            <View key={s} style={styles.stepWrap}>
              {i ? <Icon name="arrowRight" size={16} color={colors.muted} mirror={isRTL} /> : null}
              <Pressable
                onPress={() => onChange(s)}
                accessibilityRole="button"
                aria-pressed={on}
                testID={`step-${s}`}
                style={[styles.step, { borderColor: on ? colors.accent : colors.glassLine, backgroundColor: on ? colors.accent : 'transparent' }]}
              >
                <Txt variant="label" size={16} color={on ? 'onAccent' : 'heading'}>
                  {t(s)}
                </Txt>
              </Pressable>
            </View>
          );
        })}
      </View>
      {/* tall enough for the longest text, so nothing jumps */}
      <Txt size={16} style={{ minHeight: 84, maxWidth: 520 }} aria-live="polite">
        {t(`${active}Text`)}
      </Txt>
    </View>
  );
}

function Side({ title, text, chain, example }) {
  const { colors } = useTheme();
  const { t, isRTL } = useLang();
  return (
    <View style={styles.side}>
      <Txt variant="h3" size={22} color="accent">
        {title}
      </Txt>
      <Txt size={16}>{text}</Txt>
      <View style={styles.chain}>
        {chain.map((c, i) => (
          <View key={c} style={styles.stepWrap}>
            {i ? <Icon name="arrowRight" size={16} color={colors.accent} mirror={isRTL} /> : null}
            <Txt variant="label" size={17} color="heading">
              {c}
            </Txt>
          </View>
        ))}
      </View>
      <Txt variant="muted" size={15}>
        {t('example')} {example}
      </Txt>
    </View>
  );
}

function Idea({ id, wide }) {
  const { colors } = useTheme();
  const { t, isRTL } = useLang();
  const arabic = id === 'lang';
  return (
    <View style={[styles.idea, { flexBasis: wide, borderTopColor: colors.accentLine }]}>
      <Txt
        size={26}
        weight="bold"
        color="heading"
        style={[{ writingDirection: arabic ? 'rtl' : 'ltr', textAlign: isRTL ? 'right' : 'left', lineHeight: 42 }, !arabic && { fontFamily: MONO }]}
      >
        {t(`${id}F`)}
      </Txt>
      <Txt variant="h3" size={18}>
        {t(`${id}T`)}
      </Txt>
      <Txt size={15.5}>{t(`${id}P`)}</Txt>
    </View>
  );
}

function Story({ isDesktop }) {
  const { colors } = useTheme();
  const { t } = useLang();
  return (
    <View style={{ marginTop: 32 }}>
      {STORY.map((id, i) => (
        <View key={id} style={[styles.event, { gap: isDesktop ? 28 : 14 }]}>
          <Txt variant="h2" size={isDesktop ? 30 : 21} color="accent" style={{ width: isDesktop ? 170 : 78 }}>
            {t(`${id}Y`)}
          </Txt>
          <View style={styles.rail}>
            <View style={[styles.dot, { backgroundColor: colors.accent }]} />
            {i < STORY.length - 1 ? <View style={[styles.line, { backgroundColor: colors.accentLine }]} /> : null}
          </View>
          <Txt size={isDesktop ? 18 : 16} style={{ flex: 1, paddingBottom: 30, paddingTop: 3 }}>
            {t(`${id}P`)}
          </Txt>
        </View>
      ))}
    </View>
  );
}

/** Log in / fill in the details / choose a class: whatever is next for this visitor. */
function NextStep({ onLogin, testID }) {
  const { t } = useLang();
  const { user, canStudy, ready } = useAuth();
  const { isDesktop } = useLayoutMode();
  const { openDrawer } = useDrawer();
  const router = useRouter();
  if (!ready) return <View style={{ height: 48 }} />;
  if (canStudy) {
    return isDesktop ? (
      <Txt variant="label" color="accent" size={17}>
        {t('ctaB')}: {t('cta')}
      </Txt>
    ) : (
      <Button title={t('ctaB')} icon="menu" onPress={openDrawer} />
    );
  }
  return <Button title={t(user ? 'completeProfile' : 'login')} icon="lock" onPress={user ? () => router.push('/account') : onLogin} testID={testID} style={{ minWidth: 180 }} />;
}

export default function Landing() {
  const { t } = useLang();
  const { width, height, isDesktop } = useLayoutMode();
  const { user, canStudy } = useAuth();
  const router = useRouter();
  const params = useLocalSearchParams();
  const [step, setStep] = useState('sense');
  // The panel is part of this page (/?login=1), so the page stays where it is and the browser's Back closes the panel.
  const open = params.login === '1';
  const openLogin = useCallback(() => router.setParams({ login: '1' }), [router]);
  const closeLogin = useCallback(() => router.replace('/'), [router]);

  if (open && user) return <Redirect href={!canStudy ? '/account' : safeNext(params.next)} />;

  const h2 = isDesktop ? 34 : 26;
  const third = width >= 1000 ? '30%' : width >= 620 ? '45%' : '100%';
  return (
    <View style={{ flex: 1 }}>
      <View style={{ flex: 1 }} aria-hidden={open || undefined} inert={open || undefined}>
        <ScrollView style={{ flex: 1 }} testID="landing">
          <Band style={{ paddingVertical: isDesktop ? 24 : 16, minHeight: isDesktop ? Math.min(820, height - 84) : undefined, justifyContent: 'center' }}>
            <View style={[styles.hero, isDesktop ? { flexDirection: 'row', gap: 48 } : { gap: 8 }]}>
              <View style={isDesktop ? { flex: 1, gap: 18 } : { gap: 14 }}>
                <Txt variant="h1" size={isDesktop ? Math.min(56, Math.max(38, width * 0.038)) : 34} accessibilityRole="header" aria-level={1}>
                  {t('h1')}
                </Txt>
                <Txt size={isDesktop ? 18 : 16} style={{ maxWidth: 520 }}>
                  {t('lead')}
                </Txt>
                <View style={{ marginTop: 4, marginBottom: isDesktop ? 14 : 0, alignItems: 'flex-start' }}>
                  <NextStep onLogin={openLogin} testID="landing-login" />
                </View>
                {isDesktop ? <StepPicker active={step} onChange={setStep} /> : null}
              </View>
              <View style={isDesktop ? { flex: 1.15, height: Math.min(580, height * 0.72) } : { height: Math.min(360, width * 0.84) }}>
                <RobotArm active={step} />
              </View>
              {isDesktop ? null : (
                <View style={{ marginTop: 14 }}>
                  <StepPicker active={step} onChange={setStep} />
                </View>
              )}
            </View>
          </Band>

          <Band surface>
            <Heading size={h2}>{t('sidesT')}</Heading>
            <View style={styles.sides}>
              <Side title={t('aiT')} text={t('aiP')} chain={[t('aiS1'), t('aiS2'), t('aiS3')]} example={t('aiEx')} />
              <Side title={t('roT')} text={t('roP')} chain={[t('roS1'), t('roS2'), t('roS3')]} example={t('roEx')} />
            </View>
          </Band>

          <Band>
            <Heading size={h2}>{t('ideasT')}</Heading>
            <Txt size={17} style={{ marginTop: 10, maxWidth: 640 }}>
              {t('ideasP')}
            </Txt>
            <View style={styles.ideas}>
              {IDEAS.map((id) => (
                <Idea key={id} id={id} wide={third} />
              ))}
            </View>
          </Band>

          <Band surface>
            <Heading size={h2}>{t('storyT')}</Heading>
            <Story isDesktop={isDesktop} />
          </Band>

          <Band>
            <View style={{ alignItems: 'center', gap: 14 }}>
              <Txt variant="h2" size={h2} align="center" accessibilityRole="header" aria-level={2}>
                {t('endT')}
              </Txt>
              <Txt size={17} align="center">
                {t('endP')}
              </Txt>
              <NextStep onLogin={openLogin} testID="landing-login-end" />
              {user ? null : (
                <Txt variant="muted" size={15} align="center">
                  {t('noAccount')}
                </Txt>
              )}
              <Txt variant="muted" size={14} align="center" style={{ marginTop: 28 }}>
                {t('eyebrow')} · {t('uni')}
              </Txt>
            </View>
          </Band>
        </ScrollView>
      </View>
      {open ? <LoginPanel onClose={closeLogin} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  inner: { width: '100%', maxWidth: 1240, alignSelf: 'center' },
  hero: { alignItems: 'stretch', justifyContent: 'center' },
  steps: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  stepWrap: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  step: { minHeight: 44, borderWidth: 1.5, borderRadius: 999, paddingHorizontal: 18, justifyContent: 'center' },
  sides: { flexDirection: 'row', flexWrap: 'wrap', gap: 48, rowGap: 40, marginTop: 32 },
  side: { flexGrow: 1, flexShrink: 1, flexBasis: 300, minWidth: 0, gap: 14 },
  chain: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, rowGap: 4 },
  ideas: { flexDirection: 'row', flexWrap: 'wrap', gap: 36, rowGap: 36, marginTop: 36 },
  idea: { flexGrow: 1, flexShrink: 1, minWidth: 0, borderTopWidth: 2, paddingTop: 14, gap: 6 },
  event: { flexDirection: 'row', alignItems: 'stretch' },
  rail: { width: 14, alignItems: 'center' },
  dot: { width: 14, height: 14, borderRadius: 7, marginTop: 10 },
  line: { width: 2, flex: 1 },
});
