import { Txt } from '../components';

/** Split "a **b** c" into [{ text, bold }]. Only `**bold**` is supported (SPEC: paragraph inline markup). */
export function parseBold(str) {
  const out = [];
  const re = /\*\*(.+?)\*\*/g;
  let last = 0;
  let m;
  const s = String(str ?? '');
  while ((m = re.exec(s))) {
    if (m.index > last) out.push({ text: s.slice(last, m.index), bold: false });
    out.push({ text: m[1], bold: true });
    last = m.index + m[0].length;
  }
  if (last < s.length) out.push({ text: s.slice(last), bold: false });
  return out;
}

/**
 * Text with inline **bold** support. Bold runs are nested <Txt> (so Arabic gets the bold Arabic font).
 *   <InlineText variant="body">{tr(block.text)}</InlineText>
 */
export function InlineText({ children, variant = 'body', color, size, boldColor = 'heading', ...rest }) {
  const parts = parseBold(children);
  return (
    <Txt variant={variant} color={color} size={size} {...rest}>
      {parts.map((p, i) =>
        p.bold ? (
          <Txt key={i} variant={variant} size={size} weight="bold" color={boldColor}>
            {p.text}
          </Txt>
        ) : (
          p.text
        ),
      )}
    </Txt>
  );
}
