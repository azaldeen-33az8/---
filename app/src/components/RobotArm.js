import Svg, { Circle, Ellipse, G, Line, Path, Rect, Text as SvgText } from 'react-native-svg';
import { useTheme } from '../theme/ThemeProvider';
import { useLang } from '../i18n/LanguageProvider';

const MONO = 'Consolas, Menlo, monospace';

/** One arm segment: a thick bar with a shadow side and a light edge. Light comes from the upper left. */
function Link({ from: [x1, y1], to: [x2, y2], w, art }) {
  const len = Math.hypot(x2 - x1, y2 - y1);
  const nx = -(y2 - y1) / len;
  const ny = (x2 - x1) / len;
  const s = ny > 0 ? 1 : -1; // the shadow goes on the lower side
  const off = (k) => ({ x1: x1 + nx * k * s, y1: y1 + ny * k * s, x2: x2 + nx * k * s, y2: y2 + ny * k * s });
  return (
    <>
      <Line {...off(0)} stroke={art.shade} strokeWidth={w} strokeLinecap="round" />
      <Line {...off(-w * 0.12)} stroke={art.steel} strokeWidth={w * 0.72} strokeLinecap="round" />
      <Line {...off(-w * 0.36)} stroke={art.shine} strokeWidth={3} strokeLinecap="round" />
    </>
  );
}

function Joint({ at: [x, y], r, on, art }) {
  return (
    <>
      <Circle cx={x} cy={y} r={r} fill={art.dark} />
      <Circle cx={x} cy={y} r={r * 0.66} fill={on ? art.glow : art.shade} />
      <Circle cx={x} cy={y} r={r * 0.28} fill={art.dark} />
      {on ? <Circle cx={x} cy={y} r={r + 9} fill="none" stroke={art.glow} strokeWidth={3} strokeDasharray={`${r * 1.9} ${r * 1.3}`} /> : null}
    </>
  );
}

/** The landing picture: a robot arm looking at a box. active: 'sense' | 'think' | 'act' lights up the parts that do it. */
export function RobotArm({ active }) {
  const { art } = useTheme();
  const { t } = useLang();
  const sense = active === 'sense';
  const think = active === 'think';
  const act = active === 'act';
  return (
    <Svg width="100%" height="100%" viewBox="0 0 560 470" preserveAspectRatio="xMidYMax meet" accessible role="img" accessibilityLabel={t('armLabel')} aria-label={t('armLabel')}>
      {/* floor */}
      <Ellipse cx={285} cy={440} rx={275} ry={20} fill={art.floor} />

      {/* what the camera sees */}
      <Path d="M424 226 L372 398 L508 398 L452 226 Z" fill={art.glow} opacity={sense ? 0.32 : 0.07} />

      {/* controller */}
      <G>
        <Rect x={20} y={268} width={122} height={168} rx={12} fill={art.dark} />
        <Rect x={20} y={268} width={112} height={168} rx={12} fill={art.shade} />
        <Rect x={20} y={268} width={104} height={168} rx={12} fill={art.steel} />
        <Rect x={34} y={284} width={76} height={56} rx={6} fill={art.dark} stroke={think ? art.glow : art.dark} strokeWidth={3} />
        <SvgText x={72} y={307} textAnchor="middle" fill={think ? art.glow : art.shade} fontFamily={MONO} fontSize={17} fontWeight="700">1011</SvgText>
        <SvgText x={72} y={328} textAnchor="middle" fill={think ? art.glow : art.shade} fontFamily={MONO} fontSize={17} fontWeight="700">0110</SvgText>
        {[0, 1, 2].map((i) => (
          <Rect key={i} x={38} y={360 + i * 16} width={68} height={6} rx={3} fill={art.shade} />
        ))}
        <Path d="M124 412 C160 446 168 420 200 420" fill="none" stroke={think ? art.glow : art.dark} strokeWidth={7} strokeLinecap="round" />
      </G>

      {/* base */}
      <Path d="M190 436 L206 372 L306 372 L322 436 Z" fill={art.shade} />
      <Path d="M190 436 L206 372 L276 372 L270 436 Z" fill={art.steel} />
      <Rect x={178} y={428} width={156} height={14} rx={5} fill={art.dark} />

      {/* arm */}
      <Link from={[256, 352]} to={[212, 160]} w={56} art={art} />
      <Link from={[212, 160]} to={[424, 108]} w={44} art={art} />
      <Joint at={[256, 352]} r={38} on={act} art={art} />
      <Joint at={[212, 160]} r={32} on={act} art={art} />

      {/* wrist, camera, gripper */}
      <Rect x={418} y={104} width={40} height={78} rx={10} fill={art.shade} />
      <Rect x={418} y={104} width={28} height={78} rx={10} fill={art.steel} />
      <Joint at={[436, 108]} r={25} on={act} art={art} />
      <Rect x={404} y={176} width={68} height={40} rx={9} fill={art.dark} />
      <Circle cx={438} cy={206} r={15} fill={sense ? art.glow : art.shade} />
      <Circle cx={438} cy={206} r={7} fill={art.dark} />
      <Path d="M404 184 H388 L372 236 L384 268" fill="none" stroke={act ? art.glow : art.steel} strokeWidth={13} strokeLinejoin="round" strokeLinecap="round" />
      <Path d="M472 184 H488 L504 236 L492 268" fill="none" stroke={act ? art.glow : art.shade} strokeWidth={13} strokeLinejoin="round" strokeLinecap="round" />

      {/* box on its stand */}
      <Rect x={376} y={398} width={128} height={40} rx={6} fill={art.dark} />
      <Rect x={402} y={326} width={74} height={72} rx={5} fill={art.boxShade} />
      <Path d="M407 326 H456 V398 H407 Q402 398 402 393 V331 Q402 326 407 326 Z" fill={art.box} />
      <Rect x={430} y={326} width={14} height={30} fill={art.boxShade} />
    </Svg>
  );
}
