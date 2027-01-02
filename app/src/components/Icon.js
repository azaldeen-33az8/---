import Svg, { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';
import { useTheme } from '../theme/ThemeProvider';

// Simple line icons (24×24, stroke only). Class icon keys match SPEC: logic, computer, physics, math, arabic, rights, drawing.
const ICONS = {
  // --- class icons ---
  logic: (
    <>
      <Path d="M3 8h5a5 4 0 0 1 0 8H3zM3 10H1M3 14H1M13 12h3" />
      <Circle cx="18" cy="12" r="1.5" />
    </>
  ),
  computer: (
    <>
      <Rect x="3" y="4" width="18" height="12" rx="2" />
      <Path d="M9 20h6M12 16v4" />
    </>
  ),
  physics: (
    <>
      <Ellipse cx="12" cy="12" rx="9" ry="3.5" />
      <Ellipse cx="12" cy="12" rx="9" ry="3.5" transform="rotate(60 12 12)" />
      <Ellipse cx="12" cy="12" rx="9" ry="3.5" transform="rotate(120 12 12)" />
      <Circle cx="12" cy="12" r="1" />
    </>
  ),
  math: <Path d="M16 5H6l6 7-6 7h10" />,
  arabic: <Path d="M3 6c3-1 6-1 9 1 3-2 6-2 9-1v13c-3-1-6-1-9 1-3-2-6-2-9-1zM12 7v13" />,
  rights: <Path d="M12 4v16M8 20h8M5 7h14M5 7l-3 6a3 3 0 0 0 6 0zM19 7l-3 6a3 3 0 0 0 6 0z" />,
  drawing: (
    <>
      <Circle cx="12" cy="4.5" r="1.5" />
      <Path d="M11 6 6 20M13 6l5 14M8 15c2 1.5 6 1.5 8 0" />
    </>
  ),
  // --- UI icons ---
  home: <Path d="M3 11 12 4l9 7M5 10v10h14V10" />,
  menu: <Path d="M4 7h16M4 12h16M4 17h16" />,
  close: <Path d="M6 6l12 12M18 6 6 18" />,
  globe: (
    <>
      <Circle cx="12" cy="12" r="9" />
      <Path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z" />
    </>
  ),
  sun: (
    <>
      <Circle cx="12" cy="12" r="4" />
      <Path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
    </>
  ),
  moon: <Path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z" />,
  // chevron/arrow icons point "forward" in LTR; pass `mirror` (or use flip from useLang) in RTL
  chevronRight: <Path d="M9 5l7 7-7 7" />,
  chevronLeft: <Path d="M15 5l-7 7 7 7" />,
  arrowRight: <Path d="M4 12h16M14 6l6 6-6 6" />,
  arrowLeft: <Path d="M20 12H4M10 6l-6 6 6 6" />,
  download: <Path d="M12 4v11M7 10l5 5 5-5M5 20h14" />,
  check: <Path d="M5 12.5l4.5 4.5L19 7.5" />,
  x: <Path d="M6 6l12 12M18 6 6 18" />,
  alert: (
    <>
      <Circle cx="12" cy="12" r="9" />
      <Path d="M12 7.5v5.5M12 16.5v.01" />
    </>
  ),
  book: <Path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2zM4 21V5M8 7h7" />,
  quiz: (
    <>
      <Circle cx="12" cy="12" r="9" />
      <Path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .9-1 1.7M12 16.5v.01" />
    </>
  ),
  file: <Path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8zM14 3v5h5" />,
  video: (
    <>
      <Rect x="3" y="5" width="18" height="14" rx="2" />
      <Path d="M10 9.5v5l4.5-2.5z" />
    </>
  ),
  slides: (
    <>
      <Rect x="3" y="4" width="18" height="13" rx="2" />
      <Path d="M8 21h8M12 17v4M7 9h6M7 12h10" />
    </>
  ),
  bulb: <Path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.6 10.8c.7.6 1.1 1.3 1.1 2.2h5c0-.9.4-1.6 1.1-2.2A6 6 0 0 0 12 3z" />,
  info: (
    <>
      <Circle cx="12" cy="12" r="9" />
      <Path d="M12 11v5.5M12 7.5v.01" />
    </>
  ),
  code: <Path d="M8 7l-5 5 5 5M16 7l5 5-5 5" />,
  user: (
    <>
      <Circle cx="12" cy="8" r="4" />
      <Path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7" />
    </>
  ),
  lock: (
    <>
      <Rect x="5" y="11" width="14" height="10" rx="2" />
      <Path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </>
  ),
  shield: <Path d="M12 3l8 3v6c0 4.5-3.2 7.8-8 9-4.8-1.2-8-4.5-8-9V6z" />,
  logout: <Path d="M10 4H5v16h5M15 8l4 4-4 4M19 12H9" />,
  chat: <Path d="M4 5h16v11H10l-5 4v-4H4zM8 9h8M8 12.5h5" />,
  // landing tiles
  network: (
    <>
      <Circle cx="5" cy="6" r="2" />
      <Circle cx="5" cy="18" r="2" />
      <Circle cx="12" cy="12" r="2" />
      <Circle cx="19" cy="6" r="2" />
      <Circle cx="19" cy="18" r="2" />
      <Path d="M7 6.8 10.3 11M7 17.2l3.3-4.2M13.7 11 17 6.8M13.7 13l3.3 4.2" />
    </>
  ),
  robot: (
    <>
      <Rect x="5" y="7" width="14" height="11" rx="3" />
      <Path d="M12 7V4M9 21v-3M15 21v-3" />
      <Circle cx="9.5" cy="12" r="1.3" />
      <Circle cx="14.5" cy="12" r="1.3" />
      <Path d="M2 11v4M22 11v4" />
    </>
  ),
  loop: <Path d="M20 12a8 8 0 1 1-2.3-5.6M20 4v4h-4" />,
};

export const ICON_NAMES = Object.keys(ICONS);

/**
 * <Icon name="computer" size={22} color={colors.accent} strokeWidth={1.6} mirror={isRTL} />
 * Unknown names render the `book` icon. Color defaults to the theme's body text colour.
 */
export function Icon({ name, size = 22, color, strokeWidth = 1.6, mirror = false, style }) {
  const { colors } = useTheme();
  const glyph = ICONS[name] || ICONS.book;
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      style={[mirror ? { transform: [{ scaleX: -1 }] } : null, style]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      aria-hidden
    >
      <G fill="none" stroke={color || colors.text} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
        {glyph}
      </G>
    </Svg>
  );
}
