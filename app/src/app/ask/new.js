// A new question: class, lecture, then the text.
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { askQuestion, getClass, useAuth, useClasses, useFetch, useQuestions } from '../../api';
import { Bubble, Button, ChatFoot, ChatHead, Composer, ErrorState, Loading, Messages, Notice, Txt } from '../../components';
import { useLang } from '../../i18n';
import { errorText } from '../../i18n/errors';
import { useLectureName } from '../../lib/useLectureName';

/** Class first, then one of its lectures. */
function LecturePicker({ onPick }) {
  const { t, tr } = useLang();
  const { classes } = useClasses();
  const [slug, setSlug] = useState(null);
  const { data, error, loading, retry } = useFetch(slug ? (signal) => getClass(slug, { signal }) : null, [slug]);
  const chapters = data?.slug === slug ? data.chapters : null;
  return (
    <View style={{ gap: 12, marginTop: 8 }}>
      <Txt variant="label">{t('askPickClass')}</Txt>
      <View style={styles.row}>
        {(classes || []).filter((c) => c.chapterCount !== 0).map((c) => (
          <Button key={c.slug} size="sm" variant={slug === c.slug ? 'primary' : 'secondary'} title={tr(c.name)} onPress={() => setSlug(c.slug)} testID={`pick-${c.slug}`} />
        ))}
      </View>
      {error ? <ErrorState error={error} onRetry={retry} /> : null}
      {slug && !chapters && loading ? <Loading /> : null}
      {slug && chapters ? (
        <>
          <Txt variant="label">{t('askPickLecture')}</Txt>
          <View style={styles.row}>
            {chapters.map((c) => (
              <View key={c.number} style={{ maxWidth: '100%' }}>
                <Button size="sm" variant="secondary" title={`${c.number}. ${tr(c.title)}`} onPress={() => onPick({ classSlug: slug, chapter: c.number })} testID={`pick-chapter-${c.number}`} />
              </View>
            ))}
          </View>
        </>
      ) : null}
    </View>
  );
}

export default function NewQuestion() {
  const { t } = useLang();
  const { user } = useAuth();
  const router = useRouter();
  const lectureName = useLectureName();
  const params = useLocalSearchParams();
  const left = useQuestions().data?.leftToday;
  const [text, setText] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  // Opened from a lecture: that lecture is already chosen.
  const [about, setAbout] = useState(() => (typeof params.class === 'string' && /^[1-9]\d{0,5}$/.test(params.chapter) ? { classSlug: params.class, chapter: Number(params.chapter) } : null));

  const send = async () => {
    setBusy(true);
    setError(null);
    try {
      const { id } = await askQuestion(text, about);
      router.replace(`/ask/${id}`);
    } catch (e) {
      setError(e);
      setBusy(false);
    }
  };

  if (user.role === 'admin') return <Redirect href="/ask" />;
  return (
    <View style={{ flex: 1 }}>
      <ChatHead title={t('askNew')} subtitle={about ? lectureName(about.classSlug, about.chapter) : t('errLecture')}>
        {about ? <Button size="sm" variant="ghost" title={t('askChangeLecture')} onPress={() => setAbout(null)} testID="change-lecture" /> : null}
      </ChatHead>
      <Messages>
        <Bubble text={t('askIntro')} />
        <Bubble text={t('askOnlyLectures')} />
        {about || left === 0 ? null : <LecturePicker onPick={setAbout} />}
      </Messages>
      <ChatFoot>
        {error ? <Notice tone="danger">{errorText(error, t)}</Notice> : null}
        {left === 0 ? <Notice>{t('askNoneLeft')}</Notice> : (
          <>
            <Composer label={t('askLabel')} value={text} onChange={setText} onSend={send} busy={busy} ready={!!about} testID="ask" />
            {left ? <Txt variant="muted">{t('askLeft', { count: left })}</Txt> : null}
          </>
        )}
      </ChatFoot>
    </View>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 } });
