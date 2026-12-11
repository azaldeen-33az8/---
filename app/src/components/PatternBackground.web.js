import { StyleSheet, View } from 'react-native';
import { useTheme } from '../theme/ThemeProvider';

// Web: the vector asset itself (crisp at any size), as a CSS background, slice-scaled like object-fit: cover.
const PATTERN = require('../../assets/pattern-hat.svg');
const uri = typeof PATTERN === 'string' ? PATTERN : PATTERN?.uri || PATTERN?.default || '';

/** Fixed full-screen "hat" monotile pattern behind everything, at the theme's (barely visible) opacity. */
export function PatternBackground() {
  const { colors, patternOpacity } = useTheme();
  return (
    <View pointerEvents="none" style={[styles.fixed, { backgroundColor: colors.bg }]}>
      <View
        style={[
          styles.fixed,
          {
            backgroundImage: `url("${uri}")`,
            backgroundSize: 'cover',
            backgroundPosition: 'center',
            backgroundRepeat: 'no-repeat',
            opacity: patternOpacity,
            transitionProperty: 'opacity',
            transitionDuration: '300ms',
          },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  fixed: { position: 'fixed', top: 0, left: 0, right: 0, bottom: 0 },
});
