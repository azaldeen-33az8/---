// Parts of the "Ask me" chats: the list, the header, the bubbles and the box to write in.
import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useAuth } from '../api/AuthProvider';
import { useQuestions } from '../api/QuestionsProvider';
import { useLayoutMode } from '../hooks/useLayoutMode';
import { useLang } from '../i18n/LanguageProvider';
import { useLectureName } from '../lib/useLectureName';
import { day, hour } from '../lib/when';
import { useTheme } from '../theme/ThemeProvider';
import { layout } from '../theme/tokens';
import { Badge, Button, ErrorState, IconButton, Loading, focusRing } from './primitives';
import { AR_FONTS, Txt } from './Txt';
import { UnreadBadge } from './UnreadBadge';

const isWeb = Platform.OS === 'web';
const SIDE_BY_SIDE = 1080; // below this the list and the chat are two screens
const MAX = 2000;
// With a mouse: Enter sends and the box is focused at once. On a phone that would open the keyboard unasked.
const hasMouse = () => isWeb && window.matchMedia('(hover: hover) and (pointer: fine)').matches;

export const useSideBySide = () => useLayoutMode().width >= SIDE_BY_SIDE;

function Face({ name }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.face, { backgroundColor: colors.accentSoft, borderColor: colors.accentLine }]} aria-hidden>
      <Txt weight="bold" color="heading" size={18} align="center">{[...name.replace(/^ال/, '')][0]}</Txt>
    </View>
  );
}

function Row({ q, admin, current }) {
  const { t, lang } = useLang();
  const { colors } = useTheme();
  const router = useRouter();
  const lecture = useLectureName()(q.classSlug, q.chapter);
  const rejected = q.status === 'rejected';
  const mine = q.answered === admin; // the last message came from this side
  const state = rejected ? 'askRejected' : q.status === 'closed' ? 'askClosed' : admin && !q.answered ? 'askNeedsAnswer' : null;
  const badge = state ? <Badge label={t(state)} tone={rejected ? 'danger' : state === 'askClosed' ? 'neutral' : 'accent'} /> : null;
  const today = day(q.lastAt, lang, t) === t('today');
  const title = admin ? q.name || q.username : lecture;
  const about = admin && q.name ? `${q.username} · ${lecture}` : lecture; // two students can share a name, never a username
  return (
    <Pressable onPress={() => router.push(`/ask/${q.id}`)} accessibilityRole="link" aria-current={current ? 'page' : undefined} testID={`question-${q.id}`}>
      {({ hovered, focused }) => (
        <View style={[styles.row, { borderBottomColor: colors.glassLine, backgroundColor: current ? colors.accentSoft : hovered ? colors.hover : 'transparent' }, focusRing(focused, colors, true)]}>
          <Face name={title} />
          <View style={styles.grow}>
            <View style={styles.line}>
              <Txt weight="bold" color="heading" numberOfLines={1} style={styles.grow}>{title}</Txt>
              <Txt variant="caption" color={q.unread ? 'accent' : 'muted'}>{today ? hour(q.lastAt, lang) : day(q.lastAt, lang, t)}</Txt>
            </View>
            {admin ? (
              <View style={styles.line}>
                <Txt variant="muted" numberOfLines={1} style={styles.grow}>{about}</Txt>
                {badge}
              </View>
            ) : null}
            <View style={styles.line}>
              <Txt size={14} color={q.unread ? 'heading' : 'muted'} weight={q.unread ? 'semibold' : 'regular'} numberOfLines={1} style={styles.grow}>
                {mine ? `${t('askYou')}: ${q.last}` : q.last}
              </Txt>
              {admin ? null : badge}
              <UnreadBadge count={q.unread ? 1 : 0} />
            </View>
          </View>
        </View>
      )}
    </Pressable>
  );
}

export function ChatList({ currentId }) {
  const { t } = useLang();
  const { colors } = useTheme();
  const { user } = useAuth();
  const { data, error, retry } = useQuestions();
  const router = useRouter();
  const admin = user.role === 'admin';
  const items = [...(data?.items || [])].sort((a, b) => new Date(b.lastAt) - new Date(a.lastAt));
  return (
    <View style={{ flex: 1 }} testID="chat-list">
      <View style={[styles.head, { borderBottomColor: colors.glassLine }]}>
        <Txt variant="h1" size={22} accessibilityRole="header" aria-level={1} style={styles.grow}>{t(admin ? 'askMeQuestions' : 'askMe')}</Txt>
        {admin ? null : <Button size="sm" icon="chat" title={t('askNew')} onPress={() => router.push('/ask/new')} testID="ask-new" />}
      </View>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1 }}>
        {error ? <ErrorState error={error} onRetry={retry} /> : null}
        {!data && !error ? <Loading /> : null}
        {data && !items.length ? <Txt color="muted" align="center" style={{ padding: 24 }}>{t(admin ? 'askEmptyAdmin' : 'askEmpty')}</Txt> : null}
        {items.map((q) => <Row key={q.id} q={q} admin={admin} current={String(q.id) === currentId} />)}
      </ScrollView>
    </View>
  );
}

/** Top of the open chat. children: its buttons. */
export function ChatHead({ title, subtitle, face, children }) {
  const { t } = useLang();
  const { colors } = useTheme();
  const router = useRouter();
  const wide = useSideBySide();
  return (
    <View style={[styles.head, { borderBottomColor: colors.glassLine }]}>
      {wide ? null : <IconButton icon="arrowLeft" mirror label={t('askBack')} onPress={() => router.push('/ask')} />}
      {face ? <Face name={face} /> : null}
      <View style={styles.who}>
        <Txt variant="h3" accessibilityRole="header" aria-level={2} numberOfLines={1}>{title}</Txt>
        {subtitle ? <Txt variant="muted">{subtitle}</Txt> : null}
      </View>
      {children}
    </View>
  );
}

/** Messages start at the bottom, and a new one scrolls into view. */
export function Messages({ children }) {
  const ref = useRef(null);
  return (
    <ScrollView ref={ref} style={{ flex: 1 }} contentContainerStyle={styles.messages} onContentSizeChange={() => ref.current?.scrollToEnd({ animated: false })} keyboardShouldPersistTaps="handled">
      {children}
    </ScrollView>
  );
}

export function Bubble({ text, at, mine = false }) {
  const { lang } = useLang();
  const { colors } = useTheme();
  return (
    <View
      testID="message"
      style={[styles.bubble, mine ? styles.mine : styles.theirs, { backgroundColor: mine ? colors.accentSoft : colors.chip, borderColor: mine ? colors.accentLine : colors.glassLine }]}
    >
      <Txt selectable color="heading">{text}</Txt>
      {at ? <Txt variant="caption" align="end">{hour(at, lang)}</Txt> : null}
    </View>
  );
}

/** The box at the bottom. `ready` is false while something else is missing, such as the lecture. */
export function Composer({ label, value, onChange, onSend, busy, ready = true, testID }) {
  const { t, isRTL } = useLang();
  const { colors } = useTheme();
  const ref = useRef(null);
  const [focus, setFocus] = useState(false);
  const can = ready && !busy && !!value.trim();

  useEffect(() => {
    if (hasMouse()) ref.current?.focus();
  }, []);
  // The web <textarea> does not grow by itself.
  useEffect(() => {
    const el = isWeb && ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight + 2, 140)}px`;
  }, [value]);

  const onKeyPress = (e) => {
    if (e.nativeEvent.key !== 'Enter' || e.nativeEvent.shiftKey || e.nativeEvent.isComposing || !hasMouse()) return;
    e.preventDefault();
    if (can) onSend();
  };
  return (
    <View style={styles.composer}>
      <TextInput
        ref={ref}
        multiline
        rows={1}
        value={value}
        onChangeText={onChange}
        onKeyPress={onKeyPress}
        onFocus={() => setFocus(true)}
        onBlur={() => setFocus(false)}
        editable={!busy}
        maxLength={MAX}
        accessibilityLabel={label}
        placeholder={label}
        placeholderTextColor={colors.muted}
        testID={`${testID}-text`}
        style={[
          styles.input,
          { color: colors.heading, borderColor: focus ? colors.accent : colors.glassLine, backgroundColor: colors.chip, textAlign: isRTL ? 'right' : 'left', writingDirection: isRTL ? 'rtl' : 'ltr' },
          isRTL && { fontFamily: AR_FONTS.regular },
        ]}
      />
      <Button title={busy ? t('loading') : t('askSend')} onPress={onSend} disabled={!can} testID={`${testID}-send`} />
    </View>
  );
}

export function ChatFoot({ children }) {
  const { colors } = useTheme();
  return <View style={[styles.foot, { borderTopColor: colors.glassLine }]}>{children}</View>;
}

const styles = StyleSheet.create({
  grow: { flex: 1, minWidth: 0 },
  who: { flexGrow: 1, flexShrink: 1, flexBasis: 150, minWidth: 0 },
  head: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', alignContent: 'center', gap: 10, minHeight: 68, paddingVertical: 10, paddingHorizontal: 16, borderBottomWidth: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11, paddingHorizontal: 16, borderBottomWidth: 1 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  face: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  messages: { flexGrow: 1, justifyContent: 'flex-end', gap: 8, paddingVertical: 18, paddingHorizontal: 16 },
  bubble: { maxWidth: '82%', borderWidth: 1, borderRadius: 16, paddingVertical: 7, paddingHorizontal: 14, gap: 2 },
  mine: { alignSelf: 'flex-end', borderBottomEndRadius: 4 },
  theirs: { alignSelf: 'flex-start', borderTopStartRadius: 4 },
  foot: { borderTopWidth: 1, paddingVertical: 10, paddingHorizontal: 16, gap: 8 },
  composer: { flexDirection: 'row', alignItems: 'flex-end', gap: 10 },
  // 16px stops phones from zooming in on focus
  input: { flex: 1, minWidth: 0, minHeight: layout.minTouch, maxHeight: 140, borderWidth: 1, borderRadius: 22, paddingHorizontal: 16, paddingVertical: 10, fontSize: 16, ...(isWeb ? { resize: 'none', outlineStyle: 'none' } : null) },
});
