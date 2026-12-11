import Svg, { G, Path, Rect, Text as SvgText } from 'react-native-svg';
import { useTheme } from '../theme/ThemeProvider';
import { useLang } from '../i18n/LanguageProvider';
import { AR_FONTS } from './Txt';

// Sense → Think → Act loop (matches prototype/landing.html). In RTL the arrows are mirrored and the
// Sense/Think labels swap sides, so the loop reads right-to-left.
const ARROWS = [
  { d: 'M92 36 Q150 6 206 34', ctrl: [150, 6], end: [206, 34] },
  { d: 'M242 78 Q240 108 198 111', ctrl: [240, 108], end: [198, 111] },
  { d: 'M106 111 Q62 108 58 82', ctrl: [62, 108], end: [58, 82] },
];

function head([cx, cy], [ex, ey], len = 9, half = 4.5) {
  const dx = ex - cx;
  const dy = ey - cy;
  const m = Math.hypot(dx, dy) || 1;
  const ux = dx / m;
  const uy = dy / m;
  const bx = ex - ux * len;
  const by = ey - uy * len;
  return `M${ex} ${ey} L${bx - uy * half} ${by + ux * half} L${bx + uy * half} ${by - ux * half} Z`;
}

export function LoopDiagram({ width = '100%', maxHeight = 150 }) {
  const { colors } = useTheme();
  const { t, isRTL } = useLang();
  const font = isRTL ? { fontFamily: AR_FONTS.bold, fontSize: 15 } : { fontFamily: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif', fontSize: 14, fontWeight: '700' };
  const left = isRTL ? t('think') : t('sense');
  const right = isRTL ? t('sense') : t('think');
  return (
    <Svg
      width={width}
      height={maxHeight}
      viewBox="0 0 300 130"
      preserveAspectRatio="xMidYMid meet"
      accessibilityLabel={t('loopLabel')}
      accessible
      role="img"
      aria-label={t('loopLabel')}
    >
      <G transform={isRTL ? 'translate(300,0) scale(-1,1)' : undefined}>
        {ARROWS.map((a) => (
          <G key={a.d}>
            <Path d={a.d} fill="none" stroke={colors.accent} strokeWidth={2} />
            <Path d={head(a.ctrl, a.end)} fill={colors.accent} />
          </G>
        ))}
      </G>
      <Rect x={20} y={38} width={80} height={36} rx={10} fill={colors.chip} stroke={colors.glassLine} />
      <Rect x={200} y={38} width={80} height={36} rx={10} fill={colors.chip} stroke={colors.glassLine} />
      <Rect x={110} y={96} width={80} height={30} rx={10} fill={colors.accentSoft} stroke={colors.accent} />
      <SvgText x={60} y={61} textAnchor="middle" fill={colors.heading} {...font}>
        {left}
      </SvgText>
      <SvgText x={240} y={61} textAnchor="middle" fill={colors.heading} {...font}>
        {right}
      </SvgText>
      <SvgText x={150} y={116} textAnchor="middle" fill={colors.heading} {...font}>
        {t('act')}
      </SvgText>
    </Svg>
  );
}
