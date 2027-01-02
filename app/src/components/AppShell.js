import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Platform, Pressable, StyleSheet, View } from 'react-native';
import { usePathname, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { OnBackground, useTheme } from '../theme/ThemeProvider';
import { useLang } from '../i18n/LanguageProvider';
import { useAuth } from '../api/AuthProvider';
import { useUnread } from '../api/UnreadProvider';
import { useLayoutMode } from '../hooks/useLayoutMode';
import { layout, space } from '../theme/tokens';
import { Glass } from './Glass';
import { SidePanel, Logo } from './SidePanel';
import { Button, IconButton } from './primitives';
import { Txt } from './Txt';
import { UnreadBadge } from './UnreadBadge';

const isWeb = Platform.OS === 'web';
const DrawerContext = createContext({ open: false, openDrawer() {}, closeDrawer() {}, isDesktop: true });

/** { open, openDrawer, closeDrawer, isDesktop } — e.g. a screen can open the drawer on phones. */
export function useDrawer() {
  return useContext(DrawerContext);
}

function MobileTopBar({ onMenu }) {
  const { colors } = useTheme();
  const { t } = useLang();
  const insets = useSafeAreaInsets();
  const { unread } = useUnread();
  return (
    <Glass
      color={colors.topbar}
      intensity={28}
      style={[styles.topbar, { paddingTop: insets.top + 10, borderBottomColor: colors.glassLine }]}
    >
      <View>
        <IconButton icon="menu" label={t('openMenu')} onPress={onMenu} />
        <UnreadBadge count={unread} style={styles.menuBadge} />
      </View>
      <Logo size={36} variant="emblem" />
      <Txt variant="label" color="heading" numberOfLines={1} style={{ flex: 1 }}>
        {t('dept')}
      </Txt>
    </Glass>
  );
}

/** Top bar of the pages without a menu: site name (link to the landing page), language and theme. */
function PlainTopBar({ showLogin }) {
  const { colors, isDark, toggleTheme } = useTheme();
  const { t, toggleLang, isRTL } = useLang();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.plainBar, { paddingTop: insets.top + 12 }]}>
      <Pressable onPress={() => router.push('/')} accessibilityRole="link" accessibilityLabel={t('goHome')} style={styles.brand}>
        <Logo size={36} variant="emblem" />
        <Txt variant="label" color="heading" numberOfLines={1} style={{ flexShrink: 1 }}>
          {t('dept')}
        </Txt>
      </Pressable>
      <Pressable onPress={toggleLang} accessibilityRole="button" accessibilityLabel={t('switchLang')} style={[styles.lang, { borderColor: colors.glassLine }]} testID="plain-lang">
        <Txt variant="label" color="heading">
          {isRTL ? 'English' : 'العربية'}
        </Txt>
      </Pressable>
      <IconButton icon={isDark ? 'sun' : 'moon'} label={isDark ? t('toLight') : t('toDark')} onPress={toggleTheme} />
      {showLogin ? <Button size="sm" icon="lock" title={t('login')} onPress={() => router.push('/?login=1')} testID="top-login" /> : null}
    </View>
  );
}

function Drawer({ open, onClose }) {
  const { colors } = useTheme();
  const { isRTL, t } = useLang();
  const { width } = useLayoutMode();
  const insets = useSafeAreaInsets();
  const panelW = Math.min(300, Math.round(width * 0.86));
  const anim = useRef(new Animated.Value(open ? 1 : 0)).current;
  const [mounted, setMounted] = useState(open);

  useEffect(() => {
    if (open) setMounted(true);
    Animated.timing(anim, {
      toValue: open ? 1 : 0,
      duration: 220,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: !isWeb,
    }).start(({ finished }) => {
      if (finished && !open) setMounted(false);
    });
  }, [open, anim]);

  // Esc closes the drawer on web.
  useEffect(() => {
    if (!isWeb || !open) return undefined;
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!mounted) return null;
  const off = (isRTL ? 1 : -1) * (panelW + 12);
  const translateX = anim.interpolate({ inputRange: [0, 1], outputRange: [off, 0] });

  return (
    <View style={[StyleSheet.absoluteFill, { zIndex: 20 }]} pointerEvents={open ? 'auto' : 'none'}>
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: anim }]}>
        <Pressable
          style={[StyleSheet.absoluteFill, { backgroundColor: colors.backdrop }]}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel={t('closeMenu')}
        />
      </Animated.View>
      <Animated.View
        style={[styles.drawer, { width: panelW, transform: [{ translateX }] }]}
        accessibilityViewIsModal
        aria-modal
      >
        <Glass
          color={colors.drawer}
          intensity={40}
          style={[
            { flex: 1, paddingTop: insets.top, paddingBottom: insets.bottom, borderEndWidth: 1, borderColor: colors.glassLine },
          ]}
        >
          <View style={[styles.drawerClose, { top: insets.top + 12 }]}>
            <IconButton icon="close" label={t('closeMenu')} onPress={onClose} size={44} iconSize={20} />
          </View>
          <SidePanel onNavigate={onClose} />
        </Glass>
      </Animated.View>
    </View>
  );
}

/**
 * Root chrome: fixed 280px glass side panel on the start side (>= 900px) or top bar + slide-in drawer (< 900px).
 * Screens render as `children` in the main area.
 */
export function AppShell({ children }) {
  const { colors } = useTheme();
  const { isDesktop } = useLayoutMode();
  const pathname = usePathname();
  // The menu lists the lessons, so it exists only for logged-in users. Visitors get a plain top bar.
  const { user, canStudy } = useAuth();
  const bare = !canStudy;
  const [open, setOpen] = useState(false);
  const openDrawer = useCallback(() => setOpen(true), []);
  const closeDrawer = useCallback(() => setOpen(false), []);

  // Close the drawer whenever the route changes, and when switching to the desktop layout.
  useEffect(() => setOpen(false), [pathname, isDesktop]);

  const ctx = useMemo(() => ({ open, openDrawer, closeDrawer, isDesktop }), [open, openDrawer, closeDrawer, isDesktop]);

  return (
    <DrawerContext.Provider value={ctx}>
      {bare ? (
        <View style={{ flex: 1 }}>
          <OnBackground>
            <PlainTopBar showLogin={isDesktop && !user} />
          </OnBackground>
          <View style={styles.main}>{children}</View>
        </View>
      ) : isDesktop ? (
        <View style={styles.row}>
          <Glass
            color={colors.glass}
            intensity={40}
            style={[styles.fixedPanel, { borderEndColor: colors.glassLine }]}
          >
            <SidePanel />
          </Glass>
          <View style={styles.main}>{children}</View>
        </View>
      ) : (
        <View style={{ flex: 1 }}>
          <MobileTopBar onMenu={openDrawer} />
          <View style={styles.main}>{children}</View>
          <Drawer open={open} onClose={closeDrawer} />
        </View>
      )}
    </DrawerContext.Provider>
  );
}

const styles = StyleSheet.create({
  row: { flex: 1, flexDirection: 'row' },
  fixedPanel: { width: layout.panelWidth, flexShrink: 0, height: '100%', borderEndWidth: 1 },
  main: { flex: 1, minWidth: 0, minHeight: 0 },
  topbar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: 14,
    paddingBottom: 10,
    borderBottomWidth: 1,
    zIndex: 5,
  },
  menuBadge: { position: 'absolute', top: -6, end: -8, pointerEvents: 'none' },
  plainBar: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: 20, paddingBottom: 8 },
  brand: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: layout.minTouch },
  lang: { minHeight: layout.minTouch, paddingHorizontal: 14, borderWidth: 1, borderRadius: 12, justifyContent: 'center' },
  drawer: { position: 'absolute', top: 0, bottom: 0, start: 0 },
  drawerClose: { position: 'absolute', top: 12, end: 12, zIndex: 2 },
});
