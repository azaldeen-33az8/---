// Theme tokens — the ONLY place colours are defined (SPEC "Themes — 60 / 30 / 10").
// Components must read colours from useTheme().colors, never hard-code them.
//
// Dark (default): 60% black background · 30% light-gray glass/text · 10% cyan accents.
// Light:          60% cyan background  · 30% black glass/cards/bars (light text inside) · 10% light-gray accents.
//
// `colors` are the SURFACE tokens (side panel, top bar, drawer, cards and everything inside them).
// `onBackground` overrides them for content drawn directly on the 60% page background (page titles, intro,
// eyebrow, call to action, breadcrumb, section headings, buttons outside cards). <OnBackground> applies them
// to a subtree; every GlassCard switches back to the surface tokens for its children.

export const BLACK = '#0A0A0B';
export const CYAN = '#0FE6DD';
export const LIGHT_GRAY = '#E6E8EB';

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
      cardHover: 'rgba(220,224,230,0.08)',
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
      dialog: '#1C1D20', // login panel (solid)
      topbar: 'rgba(10,10,11,0.78)',
      backdrop: 'rgba(0,0,0,0.5)',
      logoBadge: 'transparent', // logo has white text: dark bg already
      pattern: '#FFFFFF',
    },
    // Directly on the black background the surface tokens already read well (headings #FFFFFF,
    // body #D6D9DE, cyan accents), so nothing is overridden.
    onBackground: {},
    // the robot arm on the landing page; glow marks the active part
    art: { steel: '#C9CED6', shine: '#FFFFFF', shade: '#7E8792', dark: '#2B2E34', floor: 'rgba(220,224,230,0.08)', box: '#F0A24B', boxShade: '#B8712A', glow: CYAN },
    patternOpacity: 0.075,
    blurTint: 'dark',
    statusBar: 'light',
  },
  light: {
    mode: 'light',
    colors: {
      // 60% cyan
      bg: CYAN,
      // 30% black surfaces with light text inside
      glass: 'rgba(10,10,11,0.86)',
      glassLine: 'rgba(230,232,235,0.16)', // dividers / borders on the black surfaces
      card: 'rgba(10,10,11,0.84)',
      cardHover: 'rgba(30,31,34,0.88)',
      chip: 'rgba(220,224,230,0.08)',
      hover: 'rgba(220,224,230,0.08)',
      text: '#D6D9DE',
      muted: '#A3A9B1',
      heading: '#FFFFFF',
      // 10% light-gray accent — active nav, buttons, badges, icons, quiz states
      accent: LIGHT_GRAY,
      accentSoft: 'rgba(230,232,235,0.12)',
      accentLine: 'rgba(230,232,235,0.45)',
      onAccent: BLACK,
      // feedback inside the black surfaces uses the soft red for AA contrast; #B3261E is used on the cyan (onBackground)
      danger: '#FF6B6B',
      dangerSoft: 'rgba(255,107,107,0.12)',
      dangerLine: 'rgba(255,107,107,0.5)',
      success: LIGHT_GRAY,
      drawer: 'rgba(10,10,11,0.94)',
      dialog: BLACK,
      topbar: 'rgba(10,10,11,0.88)',
      backdrop: 'rgba(0,0,0,0.35)',
      logoBadge: 'transparent', // logo has white text: it already sits on black surfaces
      pattern: '#FFFFFF',
    },
    // Text/controls placed directly on the cyan background: black / deep teal for contrast.
    onBackground: {
      heading: BLACK,
      text: '#0B3B39',
      muted: '#0B3B39',
      accent: BLACK,
      accentSoft: 'rgba(10,10,11,0.08)',
      accentLine: 'rgba(10,10,11,0.55)',
      onAccent: '#FFFFFF',
      glassLine: 'rgba(10,10,11,0.35)',
      chip: 'rgba(10,10,11,0.06)',
      hover: 'rgba(10,10,11,0.07)',
      danger: '#B3261E',
      dangerSoft: 'rgba(179,38,30,0.08)',
      dangerLine: 'rgba(179,38,30,0.45)',
      success: BLACK,
    },
    art: { steel: '#F3F5F7', shine: '#FFFFFF', shade: '#8C97A3', dark: BLACK, floor: 'rgba(10,10,11,0.16)', box: '#F0A24B', boxShade: '#B8712A', glow: '#FFFFFF' },
    patternOpacity: 0.2,
    blurTint: 'dark',
    statusBar: 'light',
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
