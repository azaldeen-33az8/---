import { View } from 'react-native';
import { useTheme } from '../theme/ThemeProvider';

/** Web glass surface: translucent fill + CSS backdrop-filter blur. Same API as Glass.js. */
export function Glass({ color, intensity = 40, style, children, ...rest }) {
  const { colors } = useTheme();
  const blur = `blur(${Math.round(intensity * 0.5)}px) saturate(1.2)`;
  return (
    <View
      style={[{ backgroundColor: color || colors.glass, backdropFilter: blur, WebkitBackdropFilter: blur }, style]}
      {...rest}
    >
      {children}
    </View>
  );
}
