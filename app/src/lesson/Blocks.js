// Lesson block renderers — one component per SPEC block type. All RTL-aware via <Txt> + Start/End styles.
import { useMemo, useState } from 'react';
import { Image, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { Icon, Txt } from '../components';
import { useLang } from '../i18n';
import { useTheme } from '../theme/ThemeProvider';
import { radius, space } from '../theme/tokens';
import { API_BASE } from '../api';
import { InlineText } from './InlineText';
import { svgAspect, themeSvg } from './svgTheme';

const MONO = Platform.select({
  web: 'ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace',
  ios: 'Menlo',
  default: 'monospace',
});

// Always left-to-right regardless of the UI language (code, formulas).
const LTR = { direction: 'ltr' };

export function HeadingBlock({ block }) {
  const { tr } = useLang();
  const level = block.level === 3 ? 3 : 2;
  return (
    <Txt
      variant={level === 2 ? 'h2' : 'h3'}
      accessibilityRole="header"
      aria-level={level}
      style={level === 2 ? styles.h2 : styles.h3}
    >
      {tr(block.text)}
    </Txt>
  );
}

export function ParagraphBlock({ block }) {
  const { tr } = useLang();
  return (
    <InlineText variant="body" size={16} style={styles.para}>
      {tr(block.text)}
    </InlineText>
  );
}

export function ListBlock({ block }) {
  const { tr } = useLang();
  const { colors } = useTheme();
  const items = Array.isArray(block.items) ? block.items : [];
  return (
    <View style={styles.list} accessibilityRole="list">
      {items.map((it, i) => (
        <View key={i} style={styles.listItem} accessibilityRole="listitem">
          {block.ordered ? (
            <View style={[styles.olNum, { backgroundColor: colors.accentSoft, borderColor: colors.accentLine }]}>
              <Txt variant="caption" color="heading" weight="bold" align="center">
                {i + 1}
              </Txt>
            </View>
          ) : (
            <View style={styles.bulletWrap}>
              <View style={[styles.bullet, { backgroundColor: colors.accent }]} />
            </View>
          )}
          <InlineText variant="body" size={16} style={{ flex: 1 }}>
            {tr(it)}
          </InlineText>
        </View>
      ))}
    </View>
  );
}

const CALLOUT = {
  tip: { icon: 'bulb', fg: 'accent', bg: 'accentSoft', line: 'accentLine', label: 'tip' },
  note: { icon: 'info', fg: 'text', bg: 'chip', line: 'glassLine', label: 'note' },
  warning: { icon: 'alert', fg: 'danger', bg: 'dangerSoft', line: 'dangerLine', label: 'warning' },
};

export function CalloutBlock({ block }) {
  const { tr, t } = useLang();
  const { colors } = useTheme();
  const v = CALLOUT[block.variant] || CALLOUT.note;
  return (
    <View
      style={[styles.callout, { backgroundColor: colors[v.bg], borderColor: colors[v.line], borderStartColor: colors[v.fg] }]}
      accessibilityRole={block.variant === 'warning' ? 'alert' : undefined}
    >
      <View style={styles.calloutHead}>
        <Icon name={v.icon} size={20} color={colors[v.fg]} strokeWidth={1.9} />
        <Txt variant="label" color={v.fg === 'text' ? 'heading' : v.fg}>
          {t(v.label)}
        </Txt>
      </View>
      <InlineText variant="body" size={15.5}>
        {tr(block.text)}
      </InlineText>
    </View>
  );
}

export function DefinitionBlock({ block }) {
  const { tr, t } = useLang();
  const { colors } = useTheme();
  return (
    <View style={[styles.definition, { backgroundColor: colors.card, borderColor: colors.glassLine, borderStartColor: colors.accent }]}>
      <Txt variant="eyebrow" size={11}>
        {t('definition')}
      </Txt>
      <Txt variant="h3" style={{ marginTop: 2 }}>
        {tr(block.term)}
      </Txt>
      <InlineText variant="body" size={15.5} style={{ marginTop: space.xs }}>
        {tr(block.text)}
      </InlineText>
    </View>
  );
}

export function ExampleBlock({ block }) {
  const { tr, t } = useLang();
  const { colors } = useTheme();
  return (
    <View style={[styles.example, { borderColor: colors.accentLine }]}>
      <View style={styles.calloutHead}>
        <View style={[styles.exampleTag, { backgroundColor: colors.accent }]}>
          <Txt variant="caption" color="onAccent" weight="bold">
            {t('example').replace(/[:：]\s*$/, '')}
          </Txt>
        </View>
        {block.title ? (
          <Txt variant="label" color="heading" style={{ flex: 1 }}>
            {tr(block.title)}
          </Txt>
        ) : null}
      </View>
      <InlineText variant="body" size={15.5}>
        {tr(block.text)}
      </InlineText>
    </View>
  );
}

/** Column weights from the longest text in each column (so short "term" columns stay narrow). */
function columnWeights(headers, rows, tr) {
  const n = Math.max(headers.length, ...rows.map((r) => r.length), 1);
  const w = [];
  for (let c = 0; c < n; c++) {
    let max = String(tr(headers[c]) || '').length;
    for (const r of rows) max = Math.max(max, String(tr(r[c]) || '').length);
    w.push(Math.min(4, Math.max(1, max / 24)));
  }
  return w;
}

export function TableBlock({ block }) {
  const { tr, t, isRTL } = useLang();
  const { colors } = useTheme();
  const headers = Array.isArray(block.headers) ? block.headers : [];
  const rows = Array.isArray(block.rows) ? block.rows : [];
  const weights = useMemo(() => columnWeights(headers, rows, tr), [headers, rows, tr]);
  const [boxW, setBoxW] = useState(0);
  const MIN_COL = 140;
  const minWidth = weights.reduce((s, w) => s + Math.max(MIN_COL, w * 90), 0);
  const scrolls = boxW > 0 && minWidth > boxW;
  const tableW = scrolls ? minWidth : boxW || undefined;

  const cell = (content, c, header, last) => (
    <View
      key={c}
      style={[
        styles.cell,
        { flexGrow: weights[c] || 1, flexBasis: 0, minWidth: MIN_COL, borderColor: colors.glassLine },
        !last && { borderEndWidth: 1 },
      ]}
    >
      {header ? (
        <Txt variant="label" color="heading" size={14}>
          {tr(content)}
        </Txt>
      ) : (
        <InlineText variant="small" size={14.5}>
          {tr(content)}
        </InlineText>
      )}
    </View>
  );
  const n = weights.length;
  return (
    <View style={styles.blockGap} onLayout={(e) => setBoxW(Math.floor(e.nativeEvent.layout.width))}>
      <View style={[styles.tableFrame, { borderColor: colors.glassLine, backgroundColor: colors.card }]}>
        <ScrollView horizontal showsHorizontalScrollIndicator={scrolls} scrollEnabled={scrolls}>
          <View style={{ width: tableW }} accessibilityRole="table">
            {headers.length ? (
              <View style={[styles.tr, { backgroundColor: colors.accentSoft, borderColor: colors.glassLine }]} accessibilityRole="row">
                {Array.from({ length: n }, (_, c) => cell(headers[c], c, true, c === n - 1))}
              </View>
            ) : null}
            {rows.map((r, i) => (
              <View
                key={i}
                style={[styles.tr, { borderColor: colors.glassLine }, i === rows.length - 1 && { borderBottomWidth: 0 }, i % 2 === 1 && { backgroundColor: colors.chip }]}
                accessibilityRole="row"
              >
                {Array.from({ length: n }, (_, c) => cell(r[c], c, false, c === n - 1))}
              </View>
            ))}
          </View>
        </ScrollView>
      </View>
      {scrolls ? (
        <View style={styles.scrollHint}>
          <Icon name="arrowRight" size={14} color={colors.muted} mirror={isRTL} />
          <Txt variant="caption">{t('scrollTable')}</Txt>
        </View>
      ) : null}
    </View>
  );
}

export function CodeBlock({ block }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.code, { backgroundColor: colors.chip, borderColor: colors.glassLine }, LTR]} dir="ltr">
      {block.language ? (
        <View style={[styles.codeHead, { borderColor: colors.glassLine }]}>
          <Icon name="code" size={14} color={colors.accent} strokeWidth={2} />
          <Txt variant="caption" style={styles.ltrText}>
            {block.language}
          </Txt>
        </View>
      ) : null}
      <ScrollView horizontal contentContainerStyle={{ padding: space.lg }} style={LTR}>
        <Txt
          variant="body"
          selectable
          style={[styles.ltrText, { fontFamily: MONO, fontSize: 14, lineHeight: 21, fontWeight: '400', color: colors.heading }]}
        >
          {block.code}
        </Txt>
      </ScrollView>
    </View>
  );
}

export function FormulaBlock({ block }) {
  const { tr } = useLang();
  const { colors } = useTheme();
  return (
    <View style={[styles.formula, { backgroundColor: colors.accentSoft, borderColor: colors.accentLine }]}>
      <View style={LTR} dir="ltr">
        <Txt
          variant="h3"
          align="center"
          selectable
          style={{ fontFamily: MONO, writingDirection: 'ltr', textAlign: 'center', fontSize: 20, lineHeight: 28, fontWeight: '600' }}
        >
          {block.text}
        </Txt>
      </View>
      {block.caption ? (
        <Txt variant="muted" align="center" style={{ marginTop: space.sm }}>
          {tr(block.caption)}
        </Txt>
      ) : null}
    </View>
  );
}

// Smallest label size (px on screen) a scaled-down diagram may have; below that the figure keeps a minimum
// width and scrolls sideways instead of shrinking further (phones).
const SVG_MIN_LABEL_PX = 11;

/** Smallest font-size used in the SVG markup (attribute or style), or null when none is set. */
function svgMinFont(xml) {
  let min = null;
  const re = /font-size\s*[:=]\s*["']?\s*([\d.]+)/gi;
  let m;
  while ((m = re.exec(xml || ''))) {
    const v = Number(m[1]);
    if (v > 0 && (min == null || v < min)) min = v;
  }
  return min;
}

export function SvgBlock({ block }) {
  const { tr, t, isRTL } = useLang();
  const { colors } = useTheme();
  const [w, setW] = useState(0);
  const xml = useMemo(() => themeSvg(block.xml, colors), [block.xml, colors]);
  const ar = useMemo(() => svgAspect(block.xml), [block.xml]);
  const minFont = useMemo(() => svgMinFont(block.xml) || 14, [block.xml]);
  const ideal = Math.min(Math.max(ar.w * 1.15, 360), 760);
  // Width at which the smallest label is still SVG_MIN_LABEL_PX on screen (never wider than the ideal).
  const readable = Math.min(ideal, Math.ceil((ar.w * SVG_MIN_LABEL_PX) / minFont));
  const width = w > 0 ? Math.floor(Math.max(Math.min(w, ideal), readable)) : 0;
  const height = width ? Math.round((width * ar.h) / ar.w) : 0;
  const scrolls = width > w && w > 0;
  const caption = block.caption ? tr(block.caption) : '';
  const svg = width > 0 ? <SvgXml xml={xml} width={width} height={height} /> : null;
  return (
    <View
      style={[styles.figure, { borderColor: colors.glassLine, backgroundColor: colors.card }]}
      onLayout={(e) => setW(Math.floor(e.nativeEvent.layout.width - 2 * space.lg))}
      accessibilityRole="image"
      accessibilityLabel={caption || undefined}
      testID="svg-figure"
    >
      {scrolls ? (
        <ScrollView horizontal showsHorizontalScrollIndicator style={LTR} contentContainerStyle={{ width }}>
          {svg}
        </ScrollView>
      ) : (
        <View style={{ alignItems: 'center', minHeight: height }}>{svg}</View>
      )}
      {scrolls ? (
        <View style={[styles.scrollHint, { justifyContent: 'center' }]}>
          <Icon name="arrowRight" size={14} color={colors.muted} mirror={isRTL} />
          <Txt variant="caption">{t('scrollFigure')}</Txt>
        </View>
      ) : null}
      {caption ? (
        <Txt variant="muted" align="center" style={{ marginTop: space.md }}>
          {caption}
        </Txt>
      ) : null}
    </View>
  );
}

/** image { src (relative to content/<class>/), alt } — served from the API next to the class files. */
export function ImageBlock({ block, classSlug }) {
  const { tr, t } = useLang();
  const { colors } = useTheme();
  const [w, setW] = useState(0);
  const [size, setSize] = useState(null);
  const [failed, setFailed] = useState(false);
  const src = String(block.src || '');
  const uri = /^https?:\/\//i.test(src)
    ? src
    : `${API_BASE}/files/${encodeURIComponent(classSlug)}/${src.replace(/^\.?\/?(files\/)?/, '').split('/').map(encodeURIComponent).join('/')}`;
  const alt = tr(block.alt);
  const width = Math.min(w, size?.width || w, 760);
  const height = size && width ? Math.round((width * size.height) / size.width) : Math.round(width * 0.56);
  return (
    <View
      style={[styles.figure, { borderColor: colors.glassLine, backgroundColor: colors.card }]}
      onLayout={(e) => setW(Math.floor(e.nativeEvent.layout.width - 2 * space.lg))}
    >
      {failed ? (
        <View style={[styles.imgMissing, { borderColor: colors.glassLine }]}>
          <Icon name="file" size={28} color={colors.muted} />
          <Txt variant="muted" align="center">
            {t('imageUnavailable')}
          </Txt>
        </View>
      ) : width > 0 ? (
        <Image
          source={{ uri }}
          style={{ width, height, alignSelf: 'center', borderRadius: radius.sm }}
          resizeMode="contain"
          accessibilityLabel={alt}
          alt={alt}
          onLoad={(e) => {
            const s = e?.nativeEvent?.source;
            if (s?.width && s?.height) setSize({ width: s.width, height: s.height });
          }}
          onError={() => setFailed(true)}
        />
      ) : null}
      {alt ? (
        <Txt variant="muted" align="center" style={{ marginTop: space.md }}>
          {alt}
        </Txt>
      ) : null}
    </View>
  );
}

const RENDERERS = {
  heading: HeadingBlock,
  paragraph: ParagraphBlock,
  list: ListBlock,
  callout: CalloutBlock,
  definition: DefinitionBlock,
  example: ExampleBlock,
  table: TableBlock,
  code: CodeBlock,
  formula: FormulaBlock,
  svg: SvgBlock,
  image: ImageBlock,
};

/** Renders a chapter's `blocks` array. Unknown block types are skipped. */
export function Lesson({ blocks, classSlug }) {
  return (
    <View style={styles.lesson}>
      {(blocks || []).map((b, i) => {
        const C = RENDERERS[b?.type];
        if (!C) return null;
        return <C key={i} block={b} classSlug={classSlug} />;
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  lesson: { gap: space.lg },
  blockGap: {},
  h2: { marginTop: space.lg, fontSize: 23, lineHeight: 30 },
  h3: { marginTop: space.sm },
  para: {},
  list: { gap: space.sm },
  listItem: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md },
  bulletWrap: { width: 22, height: 24, alignItems: 'center', justifyContent: 'center' },
  bullet: { width: 7, height: 7, borderRadius: 4 },
  olNum: { width: 24, height: 24, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
  callout: { borderWidth: 1, borderStartWidth: 4, borderRadius: radius.md, padding: space.lg, gap: space.sm },
  calloutHead: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  definition: { borderWidth: 1, borderStartWidth: 4, borderRadius: radius.md, padding: space.lg },
  example: { borderWidth: 1, borderStyle: 'dashed', borderRadius: radius.md, padding: space.lg, gap: space.sm },
  exampleTag: { borderRadius: 6, paddingHorizontal: 8, paddingVertical: 2 },
  tableFrame: { borderWidth: 1, borderRadius: radius.md, overflow: 'hidden' },
  tr: { flexDirection: 'row', borderBottomWidth: 1 },
  cell: { paddingHorizontal: space.md, paddingVertical: 10 },
  scrollHint: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6 },
  code: { borderWidth: 1, borderRadius: radius.md, overflow: 'hidden' },
  codeHead: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: space.lg, paddingVertical: 6, borderBottomWidth: 1 },
  ltrText: { writingDirection: 'ltr', textAlign: 'left' },
  formula: { borderWidth: 1, borderRadius: radius.md, paddingVertical: space.lg, paddingHorizontal: space.lg },
  figure: { borderWidth: 1, borderRadius: radius.md, padding: space.lg },
  imgMissing: { borderWidth: 1, borderStyle: 'dashed', borderRadius: radius.sm, padding: space.xl, alignItems: 'center', gap: space.sm },
});
