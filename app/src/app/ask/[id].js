// One chat between a student and the admin.
import { Fragment, useEffect, useState } from 'react';
import { AppState, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { getQuestion, markSeen, replyTo, setQuestionStatus, useAuth, useFetch, useQuestions, useUnread } from '../../api';
import { Badge, Bubble, Button, ChatFoot, ChatHead, Composer, ErrorState, Loading, Messages, Notice } from '../../components';
import { useLang } from '../../i18n';
import { errorText } from '../../i18n/errors';
import { useLectureName } from '../../lib/useLectureName';
import { day } from '../../lib/when';

const CHECK_MS = 30 * 1000; // new messages, while the chat is on the screen

function Chat({ id }) {
  const { t, lang } = useLang();
  const { user } = useAuth();
  const { refreshUnread } = useUnread();
  const { retry: reloadList } = useQuestions();
  const router = useRouter();
  const lectureName = useLectureName();
  const admin = user.role === 'admin';
  const { data: q, error, retry, setData } = useFetch((signal) => getQuestion(id, { signal }), [id]);
  const [text, setText] = useState('');
  const [failed, setFailed] = useState(null);
  const [busy, setBusy] = useState(false);
  const lastId = q?.messages.at(-1)?.id;

  useEffect(() => {
    if (lastId) markSeen(id, lastId).then(refreshUnread, () => {});
  }, [id, lastId, q?.status, refreshUnread]);

  useEffect(() => {
    let alive = true;
    const timer = setInterval(() => {
      // A failed check changes nothing on the screen, so a half-written reply is never lost.
      if (AppState.currentState === 'active') getQuestion(id).then((d) => alive && setData(d), () => {});
    }, CHECK_MS);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [id, setData]);

  const run = async (fn) => {
    setBusy(true);
    setFailed(null);
    try {
      await fn();
      setData(await getQuestion(id));
      reloadList();
    } catch (e) {
      setFailed(e);
    }
    setBusy(false);
  };
  const send = () => run(async () => {
    await replyTo(id, text);
    setText('');
  });
  const setStatus = (status) => run(() => setQuestionStatus(id, status));

  if (!q) {
    return (
      <View style={{ flex: 1 }}>
        <ChatHead title={t(admin ? 'askMeQuestions' : 'askMe')} />
        {error ? <ErrorState error={error} onRetry={error.notFound ? undefined : retry} message={error.notFound ? t('notFoundText') : undefined} /> : <Loading />}
      </View>
    );
  }
  const open = q.status === 'open';
  const rejected = q.status === 'rejected';
  const lecture = lectureName(q.classSlug, q.chapter);
  const other = admin ? q.name || q.username : t('askAdminName');
  const days = q.messages.map((m) => day(m.at, lang, t));
  return (
    <View style={{ flex: 1 }}>
      <ChatHead face={other} title={other} subtitle={`${admin ? q.username : t('askAdmin')} · ${lecture}`}>
        <Button size="sm" variant="ghost" title={t('askOpenLecture')} onPress={() => router.push(`/class/${q.classSlug}/${q.chapter}`)} />
        {admin && open ? (
          <>
            <Button size="sm" variant="secondary" title={t('askClose')} onPress={() => setStatus('closed')} disabled={busy} testID="close" />
            <Button size="sm" variant="secondary" title={t('askReject')} onPress={() => setStatus('rejected')} disabled={busy} testID="reject" />
          </>
        ) : null}
      </ChatHead>
      <Messages>
        {q.messages.map((m, i) => (
          <Fragment key={m.id}>
            {days[i] === days[i - 1] ? null : <Badge tone="neutral" label={days[i]} style={{ alignSelf: 'center' }} />}
            <Bubble text={m.text} at={m.at} mine={m.fromAdmin === admin} />
          </Fragment>
        ))}
      </Messages>
      <ChatFoot>
        {failed ? <Notice tone="danger">{errorText(failed, t)}</Notice> : null}
        {open ? <Composer label={t('askReply')} value={text} onChange={setText} onSend={send} busy={busy} testID="reply" /> : (
          <Notice tone={rejected ? 'danger' : 'info'}>{t(rejected ? 'askRejectedText' : 'askClosedText')}</Notice>
        )}
        {admin && !open ? <Button variant="secondary" title={t('askReopen')} onPress={() => setStatus('open')} disabled={busy} testID="reopen" /> : null}
      </ChatFoot>
    </View>
  );
}

/** A new chat starts empty, so a half-written reply never moves to another student's chat. */
export default function ChatScreen() {
  const { id } = useLocalSearchParams();
  return <Chat key={id} id={id} />;
}
