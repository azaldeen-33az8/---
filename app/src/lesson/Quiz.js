// Chapter quiz: one question at a time. Answers are checked by the API (POST /api/quiz/:id/check);
// the client never sees the correct answer before the student commits.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { Button, EmptyState, ErrorState, GlassCard, Icon, Loading, Txt, focusRing } from '../components';
import { checkAnswer, getQuiz, useFetch } from '../api';
import { useLang } from '../i18n';
import { useTheme } from '../theme/ThemeProvider';
import { radius, space } from '../theme/tokens';
import { InlineText } from './InlineText';

const isWeb = Platform.OS === 'web';
const LETTERS = { en: ['A', 'B', 'C', 'D', 'E', 'F'], ar: ['أ', 'ب', 'ج', 'د', 'هـ', 'و'] };

function ProgressBar({ total, index, results, questions, center = false }) {
  const { colors } = useTheme();
  const { t } = useLang();
  return (
    <View style={[styles.dots, center && { justifyContent: 'center' }]} accessibilityLabel={t('questionNav')} accessible>
      {Array.from({ length: total }, (_, i) => {
        const r = results[questions[i]?.id];
        const bg = r ? (r.correct ? colors.accent : colors.danger) : i === index ? colors.accentLine : colors.chip;
        return (
          <View
            key={i}
            style={[styles.dot, { backgroundColor: bg, borderColor: i === index ? colors.accent : colors.glassLine }]}
          />
        );
      })}
    </View>
  );
}

function Option({ label, letter, state, onPress, disabled }) {
  const { colors } = useTheme();
  // state: idle | selected | correct | wrong | dim
  const border =
    state === 'correct' ? colors.accent : state === 'wrong' ? colors.danger : state === 'selected' ? colors.accent : colors.glassLine;
  const bg =
    state === 'correct' ? colors.accentSoft : state === 'wrong' ? colors.dangerSoft : state === 'selected' ? colors.accentSoft : colors.card;
  const chipBg = state === 'correct' || state === 'selected' ? colors.accent : state === 'wrong' ? colors.danger : colors.chip;
  const chipFg = state === 'correct' || state === 'selected' ? 'onAccent' : state === 'wrong' ? 'onAccent' : 'text';
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="radio"
      accessibilityState={{ checked: state === 'selected' || state === 'wrong' || state === 'correct', disabled }}
      aria-checked={state === 'selected' || state === 'wrong'}
      accessibilityLabel={`${letter}. ${label}`}
    >
      {({ hovered, focused, pressed }) => (
        <View
          style={[
            styles.option,
            { borderColor: border, backgroundColor: hovered && !disabled && state === 'idle' ? colors.hover : bg },
            hovered && !disabled && state === 'idle' && { borderColor: colors.accentLine },
            state === 'dim' && { opacity: 0.6 },
            pressed && !disabled && { opacity: 0.85 },
            isWeb && { cursor: disabled ? 'default' : 'pointer' },
            focusRing(focused, colors),
          ]}
        >
          <View style={[styles.letter, { backgroundColor: chipBg }]}>
            {state === 'correct' ? (
              <Icon name="check" size={16} color={colors.onAccent} strokeWidth={2.6} />
            ) : state === 'wrong' ? (
              <Icon name="x" size={16} color={colors.onAccent} strokeWidth={2.6} />
            ) : (
              <Txt variant="caption" weight="bold" color={chipFg} align="center">
                {letter}
              </Txt>
            )}
          </View>
          <InlineText variant="body" size={15.5} style={{ flex: 1 }} color={state === 'wrong' ? 'danger' : undefined}>
            {label}
          </InlineText>
        </View>
      )}
    </Pressable>
  );
}

function Feedback({ result, chosenLabel, correctLabel }) {
  const { t, tr } = useLang();
  const { colors } = useTheme();
  const ok = result.correct;
  return (
    <View
      style={[styles.feedback, { borderColor: ok ? colors.accentLine : colors.dangerLine, backgroundColor: ok ? colors.accentSoft : colors.dangerSoft }]}
      accessibilityLiveRegion="polite"
      aria-live="polite"
    >
      <View style={styles.fbHead}>
        <View style={[styles.fbIcon, { backgroundColor: ok ? colors.accent : colors.danger }]}>
          <Icon name={ok ? 'check' : 'x'} size={18} color={colors.onAccent} strokeWidth={2.6} />
        </View>
        <Txt variant="h3" color={ok ? 'heading' : 'danger'} testID="quiz-verdict">
          {ok ? t('correct') : t('incorrect')}
        </Txt>
      </View>
      {!ok && result.chosenExplanation ? (
        <View style={styles.fbSection}>
          <Txt variant="label" color="danger" size={14}>
            {t('whyWrong')}
          </Txt>
          <Txt variant="caption">{`${t('yourAnswer')}: ${chosenLabel}`}</Txt>
          <InlineText variant="body">{tr(result.chosenExplanation)}</InlineText>
        </View>
      ) : null}
      <View style={styles.fbSection}>
        <Txt variant="label" color="heading" size={14}>
          {t('whyCorrect')}
        </Txt>
        {!ok ? <Txt variant="caption">{`${t('correctAnswer')}: ${correctLabel}`}</Txt> : null}
        <InlineText variant="body">{tr(result.explanation)}</InlineText>
      </View>
    </View>
  );
}

function Summary({ questions, results, onRetry }) {
  const { t } = useLang();
  const { surfaceColors: colors } = useTheme(); // rendered inside its GlassCard
  const total = questions.length;
  const score = questions.filter((q) => results[q.id]?.correct).length;
  const pct = total ? Math.round((score / total) * 100) : 0;
  const msg = pct >= 80 ? t('scoreGreat') : pct >= 50 ? t('scoreGood') : t('scoreLow');
  return (
    <GlassCard padding={28} style={{ alignItems: 'center' }} testID="quiz-summary">
      <View style={{ alignItems: 'center', gap: space.md, width: '100%' }}>
        <Txt variant="eyebrow">{t('quizDone')}</Txt>
        <View style={[styles.scoreRing, { borderColor: pct >= 50 ? colors.accent : colors.danger }]}>
          <Txt variant="h1" align="center" size={34}>
            {`${score}/${total}`}
          </Txt>
        </View>
        <Txt variant="h3" align="center" testID="quiz-score">
          {t('score', { score, total })}
        </Txt>
        <Txt variant="muted" align="center">
          {`${t('scorePct', { pct })} · ${msg}`}
        </Txt>
        <ProgressBar total={total} index={-1} results={results} questions={questions} center />
        <Button title={t('tryAgain')} icon="loop" onPress={onRetry} style={{ marginTop: space.sm }} />
      </View>
    </GlassCard>
  );
}

export function Quiz({ slug, chapter }) {
  const { t, tr, lang } = useLang();
  const { colors } = useTheme();
  const { data: questions, error, loading, retry } = useFetch((signal) => getQuiz(slug, chapter, { signal }), [slug, chapter]);
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState({});
  const [results, setResults] = useState({});
  const [checking, setChecking] = useState(false);
  const [checkError, setCheckError] = useState(null);
  const [done, setDone] = useState(false);
  const topRef = useRef(null);

  const reset = useCallback(() => {
    setIndex(0);
    setSelected({});
    setResults({});
    setCheckError(null);
    setDone(false);
  }, []);
  useEffect(reset, [slug, chapter, reset]);

  const scrollToTop = useCallback(() => {
    if (!isWeb) return;
    const el = topRef.current;
    if (el && typeof el.getBoundingClientRect === 'function') {
      const r = el.getBoundingClientRect();
      if (r.top < 0) el.scrollIntoView({ block: 'start', behavior: 'smooth' });
    }
  }, []);

  const header = (
    <View style={styles.head} ref={topRef}>
      <Icon name="quiz" size={22} color={colors.accent} strokeWidth={1.9} />
      <Txt variant="h2" accessibilityRole="header" aria-level={2} style={{ flex: 1 }}>
        {t('quiz')}
      </Txt>
    </View>
  );

  if (loading && !questions) return <View style={styles.wrap}>{header}<Loading /></View>;
  if (error) return <View style={styles.wrap}>{header}<ErrorState error={error} onRetry={retry} /></View>;
  const qs = Array.isArray(questions) ? questions : [];
  if (!qs.length) {
    return (
      <View style={styles.wrap}>
        {header}
        <EmptyState icon="quiz" title={t('noQuiz')} />
      </View>
    );
  }

  if (done) {
    return (
      <View style={styles.wrap}>
        {header}
        <Summary
          questions={qs}
          results={results}
          onRetry={() => {
            reset();
            scrollToTop();
          }}
        />
      </View>
    );
  }

  const q = qs[Math.min(index, qs.length - 1)];
  const sel = selected[q.id];
  const res = results[q.id];
  const letters = LETTERS[lang] || LETTERS.en;
  const isLast = index >= qs.length - 1;

  const onCheck = async () => {
    if (sel == null || checking) return;
    setChecking(true);
    setCheckError(null);
    try {
      const r = await checkAnswer(q.id, sel);
      setResults((m) => ({ ...m, [q.id]: { ...r, choice: sel } }));
    } catch (e) {
      setCheckError(e);
    } finally {
      setChecking(false);
    }
  };
  const onNext = () => {
    if (isLast) setDone(true);
    else setIndex((i) => i + 1);
    scrollToTop();
  };

  const optState = (i) => {
    if (!res) return sel === i ? 'selected' : 'idle';
    if (i === res.correctIndex) return 'correct';
    if (i === res.choice) return 'wrong';
    return 'dim';
  };

  return (
    <View style={styles.wrap}>
      {header}
      <GlassCard padding={0} testID="quiz-card">
        <View style={styles.card}>
          <View style={styles.progressRow}>
            <Txt variant="label" color="accent" size={14} testID="quiz-progress">
              {t('question', { n: index + 1, total: qs.length })}
            </Txt>
            <ProgressBar total={qs.length} index={index} results={results} questions={qs} />
          </View>
          <InlineText variant="h3" size={19} style={{ lineHeight: lang === 'ar' ? 32 : 27 }} testID="quiz-prompt">
            {tr(q.prompt)}
          </InlineText>
          <View style={styles.options} accessibilityRole="radiogroup">
            {(q.options || []).map((o, i) => (
              <Option
                key={i}
                letter={letters[i] || String(i + 1)}
                label={tr(o)}
                state={optState(i)}
                disabled={!!res || checking}
                onPress={() => setSelected((m) => ({ ...m, [q.id]: i }))}
              />
            ))}
          </View>
          {res ? (
            <Feedback
              result={res}
              chosenLabel={tr(q.options?.[res.choice])}
              correctLabel={tr(q.options?.[res.correctIndex])}
            />
          ) : null}
          {checkError ? (
            <Txt variant="small" color="danger" accessibilityRole="alert">
              {checkError.network ? t('errorNetwork') : t('answerFailed')}
            </Txt>
          ) : null}
          <View style={styles.actions}>
            {!res ? (
              <>
                {sel == null ? (
                  <Txt variant="muted" style={{ flex: 1 }}>
                    {t('selectAnswer')}
                  </Txt>
                ) : (
                  <View style={{ flex: 1 }} />
                )}
                <Button title={checking ? t('loading') : t('check')} icon="check" onPress={onCheck} disabled={sel == null || checking} testID="quiz-check" />
              </>
            ) : (
              <>
                <View style={{ flex: 1 }} />
                <Button
                  title={isLast ? t('seeResults') : t('next')}
                  iconEnd={isLast ? undefined : 'arrowRight'}
                  icon={isLast ? 'quiz' : undefined}
                  mirrorIcon
                  onPress={onNext}
                  testID="quiz-next"
                />
              </>
            )}
          </View>
        </View>
      </GlassCard>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.md },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  card: { padding: space.xl, gap: space.lg },
  progressRow: { gap: space.sm },
  dots: { flexDirection: 'row', gap: 4, alignSelf: 'stretch', justifyContent: 'flex-start' },
  dot: { flexGrow: 1, flexBasis: 0, maxWidth: 24, minWidth: 6, height: 6, borderRadius: 3, borderWidth: 1 },
  options: { gap: space.sm },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    borderWidth: 1.5,
    borderRadius: radius.md,
    paddingVertical: 12,
    paddingHorizontal: space.lg,
    minHeight: 52,
  },
  letter: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  feedback: { borderWidth: 1, borderRadius: radius.md, padding: space.lg, gap: space.md },
  fbHead: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  fbIcon: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  fbSection: { gap: 4 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: space.md, flexWrap: 'wrap' },
  scoreRing: { width: 132, height: 132, borderRadius: 66, borderWidth: 4, alignItems: 'center', justifyContent: 'center' },
});
