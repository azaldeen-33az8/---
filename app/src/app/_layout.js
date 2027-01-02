import { useEffect, useMemo } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { DarkTheme, DefaultTheme, Redirect, Slot, Stack, ThemeProvider as NavThemeProvider, usePathname } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import {
  useFonts,
  NotoNaskhArabic_400Regular,
  NotoNaskhArabic_600SemiBold,
  NotoNaskhArabic_700Bold,
} from '@expo-google-fonts/noto-naskh-arabic';
import { ThemeProvider, useTheme } from '../theme/ThemeProvider';
import { LanguageProvider, useLang } from '../i18n/LanguageProvider';
import { ClassesProvider } from '../api/ClassesProvider';
import { AuthProvider, useAuth } from '../api/AuthProvider';
import { UnreadProvider } from '../api/UnreadProvider';
import { AppShell, DirectionRoot, ErrorState, Loading, PatternBackground } from '../components';

/**
 * Only the landing page and the login page are public. This decides what to SHOW; the data itself is protected
 * by the server (requireUser) and, on the live site, by middleware.js.
 */
function Gate({ children }) {
  const path = usePathname() || '/';
  const { user, ready, canStudy, error, refresh } = useAuth();
  if (path === '/' || path === '/login') return children;
  if (!ready) return <Loading />;
  if (!user) return error ? <ErrorState error={error} onRetry={refresh} /> : <Redirect href={{ pathname: '/login', params: { next: path } }} />;
  if (path === '/account') return children;
  if (!canStudy) return <Redirect href="/account" />;
  if (path.startsWith('/admin') && user.role !== 'admin') return <Redirect href="/" />;
  return children;
}

function Root() {
  const theme = useTheme();
  const { t, ready: langReady } = useLang();
  const [fontsLoaded, fontError] = useFonts({
    NotoNaskhArabic_400Regular,
    NotoNaskhArabic_600SemiBold,
    NotoNaskhArabic_700Bold,
  });

  // Web: page background (behind overscroll) + document title follow theme / language.
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    document.body.style.backgroundColor = theme.colors.bg;
    document.title = `${t('dept')} — ${t('uni')}`;
  }, [theme.colors.bg, t]);

  // Navigation theme: transparent backgrounds so the pattern layer shows through every screen.
  const navTheme = useMemo(() => {
    const base = theme.isDark ? DarkTheme : DefaultTheme;
    return {
      ...base,
      colors: {
        ...base.colors,
        background: 'transparent',
        card: 'transparent',
        text: theme.colors.text,
        primary: theme.colors.accent,
        border: theme.colors.glassLine,
      },
    };
  }, [theme.isDark, theme.colors]);

  const ready = (fontsLoaded || fontError) && theme.ready && langReady;
  return (
    <View style={[styles.root, { backgroundColor: theme.colors.bg }]}>
      <PatternBackground />
      {ready ? (
        <DirectionRoot>
          <AuthProvider>
            <ClassesProvider>
              <UnreadProvider>
                <AppShell>
                  <Gate>
                    <NavThemeProvider value={navTheme}>
                      {Platform.OS === 'web' ? (
                        // Web: render only the current route. A Stack keeps every pushed screen mounted (hidden),
                        // which leaves several h1s and stale quiz states in the DOM; browser history still works.
                        <Slot />
                      ) : (
                        <Stack
                          screenOptions={{
                            headerShown: false,
                            contentStyle: { backgroundColor: 'transparent' },
                            animation: 'fade',
                          }}
                        />
                      )}
                    </NavThemeProvider>
                  </Gate>
                </AppShell>
              </UnreadProvider>
            </ClassesProvider>
          </AuthProvider>
        </DirectionRoot>
      ) : null}
      <StatusBar style={theme.statusBar} />
    </View>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <LanguageProvider>
          <Root />
        </LanguageProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
});
