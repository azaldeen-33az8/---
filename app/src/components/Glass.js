import { Platform, StyleSheet, View } from 'react-native';
import { BlurView } from 'expo-blur';
import { useTheme } from '../theme/ThemeProvider';

/**
 * Native glass surface: translucent light-gray fill + blur.
 * iOS: expo-blur BlurView under the tint fill. Android: expo-blur needs a BlurTargetView for real blur,
 * so we use the tint fill alone (still translucent). Web uses Glass.web.js (CSS backdrop-filter).
 *   <Glass color={colors.glass} intensity={40} style={…}>…</Glass>
 */
export function Glass({ color, intensity = 40, style, children, ...rest }) {
  const { colors, blurTint } = useTheme();
  const fill = color || colors.glass;
  return (
    <View style={[{ overflow: 'hidden' }, style]} {...rest}>
      {Platform.OS === 'ios' ? <BlurView tint={blurTint} intensity={intensity} style={StyleSheet.absoluteFill} /> : null}
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: fill }]} />
      {children}
    </View>
  );
}
