import { Image, StyleSheet, View } from 'react-native';
import { useTheme } from '../theme/ThemeProvider';

// Native: pre-rendered PNG of assets/pattern-hat.svg (white strokes, transparent) — parsing the 500 KB SVG
// with react-native-svg on every mount would be slow. Regenerate with app/scripts/render-pattern.cjs.
const PATTERN = require('../../assets/pattern-hat.png');

/** Fixed full-screen "hat" monotile pattern behind everything, at the theme's (barely visible) opacity. */
export function PatternBackground() {
  const { colors, patternOpacity } = useTheme();
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: colors.bg }]}>
      <Image source={PATTERN} resizeMode="cover" style={[StyleSheet.absoluteFill, { width: '100%', height: '100%', opacity: patternOpacity }]} />
    </View>
  );
}
