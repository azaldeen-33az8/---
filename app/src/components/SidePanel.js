import { Image, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Link, usePathname } from 'expo-router';
import { useTheme } from '../theme/ThemeProvider';
import { useLang } from '../i18n/LanguageProvider';
import { useAuth } from '../api/AuthProvider';
import { useClasses } from '../api/ClassesProvider';
import { useUnread } from '../api/UnreadProvider';
import { layout, radius, space } from '../theme/tokens';
import { Icon } from './Icon';
import { Txt } from './Txt';
import { UnreadBadge } from './UnreadBadge';
import { focusRing } from './primitives';

const LOGO = require('../../assets/logo.png'); // full logo incl. "AI & ROBOTICS" caption
const EMBLEM = require('../../assets/logo-emblem.png'); // emblem only, for small sizes
const isWeb = Platform.OS === 'web';

/** Department logo. variant 'full' includes the cream "AI & ROBOTICS" caption (dark surfaces only);
 *  'emblem' is the round badge alone, for small sizes. */
export function Logo({ size = 96, variant = 'full' }) {
  const { colors } = useTheme();
  const { t } = useLang();
  const pad = Math.round(size * 0.08);
  return (
    <View
      style={{
        width: size + pad,
        height: size + pad,
        borderRadius: Math.round(size * 0.23),
        backgroundColor: colors.logoBadge,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Image source={variant === 'emblem' ? EMBLEM : LOGO} style={{ width: size, height: size }} accessibilityLabel={t('logoAlt')} accessible />
    </View>
  );
}

function NavItem({ href, icon, image, label, count, unread, active, onNavigate }) {
  const { colors } = useTheme();
  return (
    <Link href={href} asChild>
      <Pressable
        onPress={onNavigate}
        accessibilityRole="link"
        accessibilityState={{ selected: active }}
        aria-current={active ? 'page' : undefined}
      >
        {({ hovered, focused, pressed }) => (
          <View
            style={[
              styles.item,
              { borderColor: active ? colors.accentLine : 'transparent' },
              active && { backgroundColor: colors.accentSoft },
              !active && (hovered || pressed) && { backgroundColor: colors.hover },
              isWeb && { cursor: 'pointer' },
              focusRing(focused, colors, true),
            ]}
          >
            {image ? <Image source={image} style={{ width: 26, height: 26, marginHorizontal: -2 }} /> : <Icon name={icon} size={22} color={active ? colors.accent : colors.text} />}
            <Txt
              variant="body"
              color={active ? 'heading' : 'text'}
              weight={active ? 'semibold' : 'regular'}
              size={14.5}
              numberOfLines={2}
              style={{ flex: 1 }}
            >
              {label}
            </Txt>
            {count != null ? (
              <View style={[styles.count, { backgroundColor: colors.chip }]}>
                <Txt variant="caption" color="muted" align="center">
                  {count}
                </Txt>
              </View>
            ) : null}
            <UnreadBadge count={unread} />
          </View>
        )}
      </Pressable>
    </Link>
  );
}

function ToolButton({ onPress, label, children, style }) {
  const { colors } = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={style} {...(isWeb ? { title: label } : null)}>
      {({ hovered, focused, pressed }) => (
        <View
          style={[
            styles.tool,
            { borderColor: hovered ? colors.accent : colors.glassLine },
            pressed && { opacity: 0.75 },
            isWeb && { cursor: 'pointer' },
            focusRing(focused, colors),
          ]}
        >
          {typeof children === 'function' ? children({ hovered }) : children}
        </View>
      )}
    </Pressable>
  );
}

/**
 * The side panel contents (brand, nav, language + theme toggles). The surrounding glass surface and
 * fixed/drawer placement are handled by AppShell. `onNavigate` is called after a nav item is pressed.
 */
export function SidePanel({ onNavigate }) {
  const { colors, isDark, toggleTheme } = useTheme();
  const { t, tr, toggleLang, isRTL } = useLang();
  const { classes } = useClasses();
  const { user, logout } = useAuth();
  const { unread } = useUnread();
  const pathname = usePathname() || '/';
  const activeSlug = pathname.startsWith('/class/') ? decodeURIComponent(pathname.split('/')[2] || '') : null;

  return (
    <View style={styles.panel} role="navigation" aria-label={t('mainNav')}>
      <View style={[styles.brand, { borderBottomColor: colors.glassLine }]}>
        <Logo size={150} />
        {isRTL ? (
          // the logo caption is English; show the Arabic department name under it
          <Txt variant="h3" align="center" size={17}>
            {t('dept')}
          </Txt>
        ) : null}
        <Txt variant="muted" align="center" size={12.5}>
          {t('uni')}
        </Txt>
      </View>

      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ gap: 2, paddingBottom: space.sm }}>
        <NavItem href="/" icon="home" label={t('home')} active={pathname === '/'} onNavigate={onNavigate} />
        {user?.role === 'admin' ? (
          <NavItem href="/admin" icon="shield" label={t('adminPage')} active={pathname === '/admin'} onNavigate={onNavigate} />
        ) : null}
        <Txt variant="caption" color="muted" style={[styles.section, isRTL && { letterSpacing: 0, textTransform: 'none' }]}>
          {t('classes')}
        </Txt>
        {(classes || []).map((c) => (
          <NavItem
            key={c.slug}
            href={`/class/${c.slug}`}
            icon={c.icon}
            label={tr(c.name)}
            count={c.chapterCount}
            active={activeSlug === c.slug}
            onNavigate={onNavigate}
          />
        ))}
      </ScrollView>

      {/* Outside the scrolling list, so the red number is always in sight. */}
      <View style={[styles.divider, { backgroundColor: colors.glassLine }]} />
      <NavItem
        href="/ask"
        image={EMBLEM}
        label={t(user?.role === 'admin' ? 'askMeQuestions' : 'askMe')}
        unread={unread}
        active={pathname === '/ask' || pathname.startsWith('/ask/')}
        onNavigate={onNavigate}
      />

      {user ? (
        <View style={styles.tools}>
          <Link href="/account" asChild>
            <Pressable onPress={onNavigate} accessibilityRole="link" accessibilityLabel={`${user.name} — ${t('account')}`} style={{ flex: 1, minWidth: 0 }}>
              <View style={[styles.tool, { borderColor: 'transparent', justifyContent: 'flex-start' }]}>
                <Icon name="user" size={20} color={colors.accent} />
                <Txt variant="body" numberOfLines={1} style={{ flex: 1 }}>
                  {user.name}
                </Txt>
              </View>
            </Pressable>
          </Link>
          <ToolButton onPress={logout} label={t('logout')} style={{ width: 52 }}>
            {({ hovered }) => <Icon name="logout" size={20} color={hovered ? colors.heading : colors.text} strokeWidth={1.8} mirror={isRTL} />}
          </ToolButton>
        </View>
      ) : null}
      <View style={styles.tools}>
        <ToolButton onPress={toggleLang} label={t('switchLang')} style={{ flex: 1 }}>
          {({ hovered }) => (
            <>
              <Icon name="globe" size={20} color={hovered ? colors.heading : colors.text} strokeWidth={1.8} />
              <Txt variant="body" color={hovered ? 'heading' : 'text'}>
                {t('langButton')}
              </Txt>
            </>
          )}
        </ToolButton>
        <ToolButton onPress={toggleTheme} label={isDark ? t('toLight') : t('toDark')} style={{ width: 52 }}>
          {({ hovered }) => <Icon name={isDark ? 'sun' : 'moon'} size={20} color={hovered ? colors.heading : colors.text} strokeWidth={1.8} />}
        </ToolButton>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { flex: 1, paddingTop: 22, paddingHorizontal: 16, paddingBottom: 16, gap: 6 },
  brand: { alignItems: 'center', gap: 6, paddingBottom: 16, marginBottom: 8, borderBottomWidth: 1 },
  section: { marginTop: 12, marginBottom: 4, marginHorizontal: 10, letterSpacing: 1.2, textTransform: 'uppercase' },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: layout.minTouch,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: radius.md,
    borderWidth: 1,
  },
  divider: { height: 1, marginVertical: 8, marginHorizontal: 10 },
  count: { borderRadius: 10, paddingHorizontal: 7, paddingVertical: 1, minWidth: 24 },
  tools: { flexDirection: 'row', gap: 8, marginTop: 10 },
  tool: {
    minHeight: layout.minTouch,
    borderRadius: radius.md,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 8,
  },
});
