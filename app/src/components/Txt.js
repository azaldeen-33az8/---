import { Platform, StyleSheet, Text } from 'react-native';
import { useLang } from '../i18n/LanguageProvider';
import { useTheme } from '../theme/ThemeProvider';

// Font families loaded in the root layout (see src/app/_layout.js).
export const AR_FONTS = {
  regular: 'NotoNaskhArabic_400Regular',
  semibold: 'NotoNaskhArabic_600SemiBold',
  bold: 'NotoNaskhArabic_700Bold',
};
const WEB_LATIN = '"Segoe UI", Inter, system-ui, -apple-system, Roboto, "Helvetica Neue", Arial, sans-serif';

const VARIANTS = {
  body: { fontSize: 15, lineHeight: 23, color: 'text' },
  small: { fontSize: 13, lineHeight: 19, color: 'text' },
  muted: { fontSize: 13, lineHeight: 19, color: 'muted' },
  caption: { fontSize: 12, lineHeight: 16, color: 'muted' },
  label: { fontSize: 15, lineHeight: 20, color: 'text', weight: 'semibold' },
  eyebrow: { fontSize: 13, lineHeight: 18, color: 'accent', weight: 'bold', letterSpacing: 2, upper: true },
  h1: { fontSize: 34, lineHeight: 40, color: 'heading', weight: 'bold' },
  h2: { fontSize: 22, lineHeight: 28, color: 'heading', weight: 'bold' },
  h3: { fontSize: 18, lineHeight: 24, color: 'heading', weight: 'semibold' },
};

const WEIGHT = { regular: '400', semibold: '600', bold: '700' };

const ARABIC_RE = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;

/** true when `children` is plain text (strings/numbers) with no Arabic letters, e.g. 'English', 'PDF — English', 'PPTX'. */
function isLatinOnly(children) {
  const parts = Array.isArray(children) ? children : [children];
  let text = '';
  for (const p of parts) {
    if (p == null || p === false) continue;
    if (typeof p === 'string' || typeof p === 'number') text += p;
    else return false; // nested elements: keep the Arabic font for the whole run
  }
  return text.length > 0 && !ARABIC_RE.test(text);
}

/**
 * Themed, direction-aware text. Use instead of <Text> everywhere.
 *   <Txt variant="h2">Title</Txt>
 *   <Txt variant="body" color="muted" weight="bold" align="center" size={16}>…</Txt>
 * - variant: body | small | muted | caption | label | eyebrow | h1 | h2 | h3
 * - color: a theme colour key ('text','muted','heading','accent','danger','onAccent') or a raw colour string
 * - weight: regular | semibold | bold   - align: 'start' (default) | 'center' | 'end'
 * - Arabic automatically uses Noto Naskh Arabic, right alignment and a taller line height; Latin-only strings
 *   (e.g. 'English', 'PDF — English') keep the Latin UI font in the Arabic UI.
 */
export function Txt({ variant = 'body', color, weight, align = 'start', size, style, children, ...rest }) {
  const { colors } = useTheme();
  const { isRTL } = useLang();
  const v = VARIANTS[variant] || VARIANTS.body;
  const w = weight || v.weight || 'regular';
  const colorKey = color || v.color;
  const fontSize = size || v.fontSize;
  const lineHeight = Math.round((size ? size * (v.lineHeight / v.fontSize) : v.lineHeight) * (isRTL ? 1.18 : 1));
  const textAlign = align === 'center' ? 'center' : (align === 'end') !== isRTL ? 'right' : 'left';

  const base = {
    color: colors[colorKey] || colorKey,
    fontSize,
    lineHeight,
    textAlign,
    writingDirection: isRTL ? 'rtl' : 'ltr',
  };
  if (isRTL && !isLatinOnly(children)) {
    base.fontFamily = AR_FONTS[w];
  } else {
    base.fontWeight = WEIGHT[w];
    if (Platform.OS === 'web') base.fontFamily = WEB_LATIN;
    if (!isRTL && v.letterSpacing) base.letterSpacing = v.letterSpacing;
    if (!isRTL && v.upper) base.textTransform = 'uppercase';
  }
  return (
    <Text style={[base, StyleSheet.flatten(style)]} {...rest}>
      {children}
    </Text>
  );
}
