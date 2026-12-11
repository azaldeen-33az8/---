import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { OnBackground, Surface, useTheme } from '../theme/ThemeProvider';
import { useLang } from '../i18n/LanguageProvider';
import { useLayoutMode } from '../hooks/useLayoutMode';
import { layout, radius, space } from '../theme/tokens';
import { Glass } from './Glass';
import { Icon } from './Icon';
import { Txt } from './Txt';

const isWeb = Platform.OS === 'web';

/**
 * Web-only focus ring style (keyboard focus visible, AA). Use `inset` inside scroll views / clipped containers.
 *   style={[…, focusRing(focused, colors)]}   (focused comes from Pressable's render-prop state)
 */
export function focusRing(focused, colors, inset = false) {
  if (!isWeb || !focused) return null;
  return { outlineStyle: 'solid', outlineWidth: 2, outlineColor: colors.accent, outlineOffset: inset ? -2 : 2 };
}

/**
 * Glass card (30% light-gray surface). Pressable when `onPress` or `href` is given.
 *   <GlassCard>…</GlassCard>
 *   <GlassCard onPress={() => router.push(`/class/${slug}`)} accessibilityLabel="…" active={false}>…</GlassCard>
 * Props: padding (default 20), radius (default 20), active (accent border), style, blur (default true on cards), children.
 */
export function GlassCard({ children, onPress, padding = 20, radius: r = radius.xl, active = false, style, accessibilityLabel, ...rest }) {
  // The card itself and its content use the SURFACE tokens (black cards with light text in the light theme);
  // the focus ring sits outside the card, so it uses the surrounding context's accent.
  const { colors: outer, surfaceColors: colors } = useTheme();
  const base = {
    borderRadius: r,
    borderWidth: 1,
    borderColor: active ? colors.accentLine : colors.glassLine,
    padding,
  };
  if (!onPress) {
    return (
      <Glass color={colors.card} intensity={20} style={[base, style]} {...rest}>
        <Surface>{children}</Surface>
      </Glass>
    );
  }
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={accessibilityLabel} {...rest}>
      {({ hovered, pressed, focused }) => (
        <Glass
          color={hovered || pressed ? colors.cardHover : colors.card}
          intensity={20}
          style={[
            base,
            (hovered || focused) && { borderColor: colors.accentLine },
            pressed && { opacity: 0.85 },
            isWeb && { transitionProperty: 'background-color, border-color', transitionDuration: '150ms', cursor: 'pointer' },
            focusRing(focused, outer),
            style,
          ]}
        >
          <Surface>{children}</Surface>
        </Glass>
      )}
    </Pressable>
  );
}

/**
 * Button. variants: 'primary' (accent fill), 'secondary' (outlined glass), 'ghost' (text only).
 *   <Button title={t('retry')} onPress={retry} icon="download" variant="secondary" disabled={!url} />
 * Min height 44. `icon` is an Icon name drawn on the start side; `iconEnd` on the end side
 * (pass mirrorIcon for arrows that should flip in RTL). `hint` shows under the label (e.g. "Not available yet").
 */
export function Button({
  title,
  onPress,
  variant = 'primary',
  icon,
  iconEnd,
  mirrorIcon = false,
  disabled = false,
  hint,
  size = 'md',
  style,
  accessibilityLabel,
  ...rest
}) {
  const { colors } = useTheme();
  const { isRTL } = useLang();
  const primary = variant === 'primary';
  const fg = disabled ? colors.muted : primary ? colors.onAccent : variant === 'ghost' ? colors.accent : colors.text;
  const mirror = mirrorIcon && isRTL;
  return (
    <Pressable
      onPress={disabled ? undefined : onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel || (hint ? `${title} — ${hint}` : title)}
      accessibilityState={{ disabled }}
      {...rest}
    >
      {({ hovered, pressed, focused }) => (
        <View
          style={[
            styles.btn,
            size === 'sm' && styles.btnSm,
            primary
              ? { backgroundColor: disabled ? colors.chip : colors.accent, borderColor: disabled ? colors.glassLine : colors.accent }
              : variant === 'secondary'
                ? { backgroundColor: hovered && !disabled ? colors.hover : 'transparent', borderColor: hovered && !disabled ? colors.accent : colors.glassLine }
                : { backgroundColor: hovered && !disabled ? colors.hover : 'transparent', borderColor: 'transparent' },
            primary && hovered && !disabled && { opacity: 0.9 },
            pressed && !disabled && { opacity: 0.75 },
            disabled && { opacity: 0.7 },
            isWeb && { cursor: disabled ? 'not-allowed' : 'pointer' },
            focusRing(focused, colors),
            style,
          ]}
        >
          {icon ? <Icon name={icon} size={20} color={fg} strokeWidth={1.8} mirror={mirror} /> : null}
          <View style={{ flexShrink: 1 }}>
            <Txt variant="label" color={fg} align="center" size={size === 'sm' ? 14 : 15}>
              {title}
            </Txt>
            {hint ? (
              <Txt variant="caption" color={disabled ? 'muted' : fg} align="center">
                {hint}
              </Txt>
            ) : null}
          </View>
          {iconEnd ? <Icon name={iconEnd} size={20} color={fg} strokeWidth={1.8} mirror={mirror} /> : null}
        </View>
      )}
    </Pressable>
  );
}

/** Square icon-only button (44×44) with an accessibility label. <IconButton icon="menu" label={t('openMenu')} onPress={…} /> */
export function IconButton({ icon, label, onPress, mirror = false, size = 44, style, iconSize = 22 }) {
  const { colors } = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} {...(isWeb ? { title: label } : null)}>
      {({ hovered, focused, pressed }) => (
        <View
          style={[
            styles.iconBtn,
            { width: size, height: size, borderColor: hovered ? colors.accent : colors.glassLine },
            hovered && { backgroundColor: colors.hover },
            pressed && { opacity: 0.75 },
            isWeb && { cursor: 'pointer' },
            focusRing(focused, colors),
            style,
          ]}
        >
          <Icon name={icon} size={iconSize} color={hovered ? colors.heading : colors.text} strokeWidth={1.8} mirror={mirror} />
        </View>
      )}
    </Pressable>
  );
}

/**
 * Small pill label. tone: 'accent' (cyan outline/soft fill) | 'neutral' (gray chip) | 'solid' (accent fill) | 'danger'.
 *   <Badge label="PPTX" tone="accent" icon="file" />   <Badge label="3" tone="neutral" />
 */
export function Badge({ label, tone = 'accent', icon, style }) {
  const { colors } = useTheme();
  const map = {
    accent: { bg: colors.accentSoft, border: colors.accentLine, fg: colors.heading, ic: colors.accent },
    neutral: { bg: colors.chip, border: 'transparent', fg: colors.muted, ic: colors.muted },
    solid: { bg: colors.accent, border: colors.accent, fg: colors.onAccent, ic: colors.onAccent },
    danger: { bg: colors.dangerSoft, border: colors.dangerLine, fg: colors.danger, ic: colors.danger },
  };
  const c = map[tone] || map.accent;
  return (
    <View style={[styles.badge, { backgroundColor: c.bg, borderColor: c.border }, style]}>
      {icon ? <Icon name={icon} size={14} color={c.ic} strokeWidth={2} /> : null}
      <Txt variant="caption" color={c.fg} weight="semibold">
        {label}
      </Txt>
    </View>
  );
}

/**
 * Page wrapper used by every screen. Scrolls by default, centres content to maxWidth, applies responsive padding.
 *   <ScreenContainer>…</ScreenContainer>
 *   <ScreenContainer scroll={false} center>…</ScreenContainer>   // fixed one-screen layout, vertically centred
 * Props: scroll (true), center (false: vertical centring), maxWidth (1120), padded (true), contentStyle, children.
 */
export function ScreenContainer({ children, scroll = true, center = false, maxWidth = layout.contentMaxWidth, padded = true, contentStyle }) {
  const { isDesktop, width } = useLayoutMode();
  const padH = !padded ? 0 : isDesktop ? Math.min(56, Math.max(24, width * 0.035)) : 16;
  const padV = !padded ? 0 : isDesktop ? 32 : 20;
  const inner = (
    <View style={[{ width: '100%', maxWidth, alignSelf: 'center' }, contentStyle]}>
      <OnBackground>{children}</OnBackground>
    </View>
  );
  if (!scroll) {
    return (
      <View style={{ flex: 1, paddingHorizontal: padH, paddingVertical: padV, justifyContent: center ? 'center' : 'flex-start' }}>
        {inner}
      </View>
    );
  }
  return (
    <ScrollView
      style={{ flex: 1 }}
      contentContainerStyle={{ flexGrow: 1, paddingHorizontal: padH, paddingVertical: padV, justifyContent: center ? 'center' : 'flex-start' }}
      keyboardShouldPersistTaps="handled"
    >
      {inner}
    </ScrollView>
  );
}

/** Centered spinner + label. <Loading /> or <Loading label="…" /> */
export function Loading({ label, style }) {
  const { colors } = useTheme();
  const { t } = useLang();
  return (
    <View style={[styles.state, style]} accessibilityRole="progressbar" accessibilityLabel={label || t('loading')}>
      <ActivityIndicator color={colors.accent} size="large" />
      <Txt variant="muted" align="center" style={{ marginTop: space.md }}>
        {label || t('loading')}
      </Txt>
    </View>
  );
}

/**
 * Error panel with optional retry. Pass the error from useFetch: network errors get a friendly message.
 *   <ErrorState error={error} onRetry={retry} />    <ErrorState title={t('notFoundTitle')} message="…" />
 */
export function ErrorState({ error, title, message, onRetry, style }) {
  const { surfaceColors: colors } = useTheme(); // content sits inside the GlassCard
  const { t } = useLang();
  const msg = message || (error?.network ? t('errorNetwork') : error?.message) || t('errorNetwork');
  return (
    <View style={[styles.state, style]} accessibilityRole="alert">
      <GlassCard style={styles.stateCard}>
        <View style={{ alignItems: 'center', gap: space.md }}>
          <Icon name="alert" size={36} color={colors.danger} />
          <Txt variant="h3" align="center">
            {title || (error?.notFound ? t('notFoundTitle') : t('errorTitle'))}
          </Txt>
          <Txt variant="body" color="muted" align="center">
            {msg}
          </Txt>
          {onRetry ? <Button title={t('retry')} onPress={onRetry} variant="secondary" style={{ marginTop: space.sm }} /> : null}
        </View>
      </GlassCard>
    </View>
  );
}

/** Empty state. <EmptyState icon="book" title={t('emptyTitle')} message={t('noChapters')} action={<Button …/>} /> */
export function EmptyState({ icon = 'book', title, message, action, style }) {
  const { surfaceColors: colors } = useTheme(); // content sits inside the GlassCard
  const { t } = useLang();
  return (
    <View style={[styles.state, style]}>
      <GlassCard style={styles.stateCard}>
        <View style={{ alignItems: 'center', gap: space.md }}>
          <View style={[styles.emptyIcon, { backgroundColor: colors.accentSoft, borderColor: colors.accentLine }]}>
            <Icon name={icon} size={28} color={colors.accent} />
          </View>
          <Txt variant="h3" align="center">
            {title || t('emptyTitle')}
          </Txt>
          {message ? (
            <Txt variant="body" color="muted" align="center">
              {message}
            </Txt>
          ) : null}
          {action || null}
        </View>
      </GlassCard>
    </View>
  );
}

const styles = StyleSheet.create({
  btn: {
    minHeight: layout.minTouch,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: radius.md,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
  },
  btnSm: { minHeight: 40, paddingHorizontal: 12, paddingVertical: 6 },
  iconBtn: { borderRadius: radius.md, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 4,
    borderRadius: radius.sm,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  state: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: space.xl, minHeight: 240 },
  stateCard: { width: '100%', maxWidth: 440, padding: space.xl },
  emptyIcon: { width: 56, height: 56, borderRadius: 16, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});
