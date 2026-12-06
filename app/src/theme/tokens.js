// Theme tokens — the ONLY place colours are defined (SPEC "Themes — 60 / 30 / 10").
// Components must read colours from useTheme().colors, never hard-code them.
//
// Dark (default): 60% black background · 30% light-gray glass/text · 10% cyan accents.
// Light:          60% cyan background  · 30% light-gray glass       · 10% black accents.

export const BLACK = '#0A0A0B';
export const CYAN = '#0FE6DD';

export const themes = {
  dark: {
    mode: 'dark',
    colors: {
      // 60%
      bg: BLACK,
      // 30% light gray
      glass: 'rgba(220,224,230,0.10)', // side panel
      glassLine: 'rgba(220,224,230,0.18)', // borders / dividers
      card: 'rgba(220,224,230,0.06)', // cards / tiles
      chip: 'rgba(220,224,230,0.06)', // small pills (counts, step chips)
      hover: 'rgba(220,224,230,0.08)',
      text: '#D6D9DE',
      muted: '#9AA0A8',
      heading: '#FFFFFF',
      // 10% accent (cyan) — active nav, buttons, badges, links, focus, quiz correct
      accent: CYAN,
      accentSoft: 'rgba(15,230,221,0.10)',
      accentLine: 'rgba(15,230,221,0.35)',
      onAccent: BLACK, // text/icons drawn ON an accent fill
      // feedback (sparingly)
      danger: '#FF6B6B',
      dangerSoft: 'rgba(255,107,107,0.10)',
      dangerLine: 'rgba(255,107,107,0.45)',
      success: CYAN,
      // chrome
      drawer: 'rgba(30,31,34,0.92)', // mobile drawer (more opaque than the fixed panel)
      topbar: 'rgba(10,10,11,0.78)',
      backdrop: 'rgba(0,0,0,0.5)',
      logoBadge: 'transparent', // logo has white text: dark bg already
      pattern: '#FFFFFF',
    },
    patternOpacity: 0.075,
    blurTint: 'dark',
    statusBar: 'light',
  },
  light: {
    mode: 'light',
    colors: {
      bg: CYAN,
      glass: 'rgba(236,239,242,0.84)',
      glassLine: 'rgba(255,255,255,0.95)',
      card: 'rgba(236,239,242,0.80)',
      chip: 'rgba(10,10,11,0.05)',
      hover: 'rgba(10,10,11,0.06)',
      text: '#0E2F2E',
      muted: '#2F5553',
      heading: BLACK,
      accent: BLACK,
      accentSoft: 'rgba(10,10,11,0.08)',
      accentLine: 'rgba(10,10,11,0.55)',
      onAccent: '#FFFFFF',
      danger: '#B3261E',
      dangerSoft: 'rgba(179,38,30,0.08)',
      dangerLine: 'rgba(179,38,30,0.45)',
      success: BLACK,
      drawer: 'rgba(236,239,242,0.95)',
      topbar: 'rgba(15,230,221,0.85)',
      backdrop: 'rgba(0,0,0,0.35)',
      logoBadge: BLACK, // logo always sits on a black badge in light mode
      pattern: '#FFFFFF',
    },
    patternOpacity: 0.2,
    blurTint: 'light',
    statusBar: 'dark',
  },
};

// Non-colour tokens shared by both themes.
export const radius = { sm: 10, md: 12, lg: 16, xl: 20, pill: 999 };
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 };
export const layout = {
  panelWidth: 280,
  desktopBreakpoint: 900, // >= 900: fixed side panel; < 900: top bar + drawer
  topbarHeight: 64,
  minTouch: 44,
  contentMaxWidth: 1120,
};
export const fontSize = { xs: 12, sm: 13, md: 15, lg: 17, xl: 20, xxl: 24, h1: 34 };
