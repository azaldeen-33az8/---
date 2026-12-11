import { useWindowDimensions } from 'react-native';
import { layout } from '../theme/tokens';

/** { width, height, isDesktop } — isDesktop = width >= 900 (fixed side panel), else top bar + drawer. */
export function useLayoutMode() {
  const { width, height } = useWindowDimensions();
  return { width, height, isDesktop: width >= layout.desktopBreakpoint };
}
