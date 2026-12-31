import { useMemo, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { addUser, decideRequest, getEvents, getUsers, importUsers, removeDevice, useAuth, useFetch, userAction } from '../api';
import { Badge, Button, ErrorState, Field, GlassCard, Loading, Notice, ScreenContainer, Txt } from '../components';
import { useLang } from '../i18n';
import { errorText } from '../i18n/errors';
import { toCsv, toStudents } from '../lib/classList';
import { useTheme } from '../theme/ThemeProvider';

const isWeb = Platform.OS === 'web';
const PART = 20; // students per import request
const when = (d, lang) => (d ? new Date(d).toLocaleString(lang === 'ar' ? 'ar-IQ' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : '—');

function saveCsv(name, text) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

/** Button that asks once more before doing something that cannot be taken back lightly. */
function ConfirmButton({ title, onPress, ...rest }) {
  const { t } = useLang();
  const [armed, setArmed] = useState(false);
  if (!armed) return <Button size="sm" variant="secondary" title={title} onPress={() => setArmed(true)} {...rest} />;
  return (
    <View style={styles.row}>
      <Button size="sm" title={t('confirmDo', { action: title })} onPress={() => { setArmed(false); onPress(); }} testID="confirm" />
      <Button size="sm" variant="ghost" title={t('cancel')} onPress={() => setArmed(false)} />
    </View>
  );
}

/** Passwords are shown once: the server keeps only a scrambled copy. */
function Passwords({ list, onClose }) {
  const { t } = useLang();
  const good = list.filter((r) => r.password);
  const bad = list.filter((r) => r.error);
  return (
    <GlassCard active>
      <View style={{ gap: 12 }} testID="passwords">
        <Txt variant="h3">{t('newPasswords')}</Txt>
        {good.length ? <Txt variant="muted">{t('newPasswordsText')}</Txt> : null}
        {good.slice(0, 200).map((r) => (
          <Txt key={r.username} selectable>
            {r.name} · {r.username} · <Txt weight="bold" color="accent" selectable>{r.password}</Txt>
          </Txt>
        ))}
        {bad.length ? <Notice tone="danger">{`${t('notAdded')} ${bad.map((r) => `${r.username || r.name || '?'} (${errorText({ code: r.error }, t)})`).join(' · ')}`}</Notice> : null}
        <View style={styles.row}>
          {isWeb && good.length ? (
            <Button size="sm" icon="download" title={t('downloadList')} onPress={() => saveCsv('student-passwords.csv', toCsv([t('fullName'), t('username'), t('password')], good.map((r) => [r.name, r.username, r.password])))} />
          ) : null}
          <Button size="sm" variant="secondary" title={t('doneClose')} onPress={onClose} />
        </View>
      </View>
    </GlassCard>
  );
}

function AddStudents({ onDone }) {
  const { t } = useLang();
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [found, setFound] = useState(null);
  const [error, setError] = useState(null);
  const [progress, setProgress] = useState('');

  const one = async () => {
    setError(null);
    try {
      onDone([await addUser({ name, username })]);
      setName('');
      setUsername('');
    } catch (e) {
      setError(e);
    }
  };
  const pick = () => {
    const input = Object.assign(document.createElement('input'), { type: 'file', accept: '.xlsx' });
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) return;
      setError(null);
      setFound(null);
      try {
        // The file is read here in the browser; only names, usernames and passwords are sent.
        const { readSheet } = await import('read-excel-file/browser');
        setFound(toStudents(await readSheet(file)));
      } catch (e) {
        setError(e.code ? e : { code: 'BAD_FILE' });
      }
    };
    input.click();
  };
  const send = async () => {
    const done = [];
    setError(null);
    try {
      for (let i = 0; i < found.length; i += PART) {
        setProgress(`${i} / ${found.length}`);
        done.push(...(await importUsers(found.slice(i, i + PART))));
      }
      setFound(null);
    } catch (e) {
      // Keep what is left, so nobody is added twice and the passwords made so far are not lost.
      setFound(found.slice(done.length));
      setError(e);
    }
    setProgress('');
    if (done.length) onDone(done);
  };

  return (
    <GlassCard>
      <View style={{ gap: 14 }}>
        <Txt variant="h3">{t('addStudents')}</Txt>
        <View style={styles.row}>
          <Field label={t('fullName')} value={name} onChangeText={setName} style={styles.grow} testID="add-name" />
          <Field label={t('username')} value={username} onChangeText={setUsername} autoCapitalize="none" style={styles.grow} testID="add-username" />
        </View>
        <View style={styles.row}>
          <Button title={t('addStudent')} onPress={one} disabled={!username.trim()} testID="add-one" />
          {isWeb ? <Button variant="secondary" icon="file" title={t('importExcel')} onPress={pick} testID="import-pick" /> : null}
        </View>
        <Txt variant="muted">{t('importHelp')}</Txt>
        {found ? (
          <View style={{ gap: 10 }}>
            <Notice>{`${t('studentsFound', { count: found.length })} ${found.slice(0, 5).map((s) => `${s.name || s.username} (${s.username})`).join('، ')}${found.length > 5 ? ' …' : ''}`}</Notice>
            <View style={styles.row}>
              <Button title={progress || t('importNow')} onPress={send} disabled={Boolean(progress)} testID="import-send" />
              <Button variant="ghost" title={t('cancel')} onPress={() => setFound(null)} disabled={Boolean(progress)} />
            </View>
          </View>
        ) : null}
        {error ? <Notice tone="danger">{errorText(error, t)}</Notice> : null}
      </View>
    </GlassCard>
  );
}

function RequestBox({ user, request, act }) {
  const { t, lang } = useLang();
  const { colors } = useTheme();
  const device = user.devices.find((d) => d.id === request.deviceId);
  const [old, setOld] = useState(null);
  const decide = (d) => act(() => decideRequest(user.id, request.id, d));
  return (
    <View style={[styles.box, { borderColor: colors.accentLine, backgroundColor: colors.accentSoft }]} testID="request">
      <Txt weight="bold">{t('wantsDevice', { device: device?.label || '?' })}</Txt>
      <Txt variant="muted">{`${when(request.at, lang)}${request.reason ? ` — ${request.reason}` : ''}`}</Txt>
      <View style={styles.row}>
        <Button size="sm" title={t('allowExtra')} onPress={() => decide({ action: 'extra' })} testID="allow-extra" />
        <Button size="sm" variant="secondary" title={t('refuse')} onPress={() => decide({ action: 'refuse' })} />
      </View>
      <Txt variant="muted">{t('orReplace')}</Txt>
      <View style={styles.row}>
        {user.devices.filter((d) => d.status === 'approved').map((d) => (
          <Button key={d.id} size="sm" variant={old === d.id ? 'primary' : 'secondary'} title={`${d.label} · ${when(d.lastSeen, lang)}`} onPress={() => setOld(d.id)} />
        ))}
        {old ? <Button size="sm" title={t('replaceIt')} onPress={() => decide({ action: 'swap', removeDeviceId: old })} testID="swap" /> : null}
      </View>
    </View>
  );
}

function Student({ user, act, open, onToggle }) {
  const { t, lang } = useLang();
  const { colors } = useTheme();
  const isAdmin = user.role === 'admin';
  const used = user.devices.filter((d) => d.status === 'approved').length;
  const run = (action) => act(() => userAction(user.id, action), action === 'password');
  return (
    <View style={[styles.student, { borderTopColor: colors.glassLine }]} testID={`user-${user.username}`}>
      <Pressable onPress={onToggle} accessibilityRole="button" accessibilityState={{ expanded: open }} style={styles.studentHead}>
        <View style={{ flex: 1, minWidth: 140 }}>
          <Txt weight="semibold" color="heading">{user.name || user.username}</Txt>
          <Txt variant="muted">{`${user.username} · ${t('lastLogin')} ${when(user.lastLogin, lang)}`}</Txt>
        </View>
        {user.requests.length ? <Badge label={t('requestBadge')} tone="solid" /> : null}
        {user.status === 'banned' ? <Badge label={t('bannedBadge')} tone="danger" /> : null}
        <Badge label={isAdmin ? t('adminNoLimit') : t('devicesUsed', { used, limit: user.deviceLimit })} tone="neutral" />
      </Pressable>
      {open ? (
        <View style={{ gap: 12, paddingBottom: 14 }}>
          {user.status === 'banned' ? <Notice tone="danger">{t(user.banReason === 'devices' ? 'bannedDevices' : 'bannedAdmin')}</Notice> : null}
          {user.requests.map((q) => <RequestBox key={q.id} user={user} request={q} act={act} />)}
          {isAdmin ? null : (
            <Txt selectable testID="details">
              {user.profileDone ? `${t('phone')}: \u2066${user.phone}\u2069 · ${t('group')}: ${user.group}` : t('profileMissing')}
            </Txt>
          )}
          {user.devices.length ? null : <Txt variant="muted">{t('noDevices')}</Txt>}
          {user.devices.map((d) => (
            <View key={d.id} style={styles.row}>
              <View style={{ flex: 1, minWidth: 180 }}>
                <Txt>{d.label}</Txt>
                <Txt variant="muted">{`${t('lastSeen')} ${when(d.lastSeen, lang)} · IP ${d.ip || '—'}`}</Txt>
              </View>
              {d.status === 'blocked' ? <Badge label={t('blockedBadge')} tone="danger" /> : null}
              {isAdmin ? null : <ConfirmButton title={t('removeDevice')} onPress={() => act(() => removeDevice(user.id, d.id))} />}
            </View>
          ))}
          {isAdmin ? null : (
            <View style={styles.row}>
              {user.status === 'banned' ? <Button size="sm" title={t('unban')} onPress={() => run('unban')} testID="unban" /> : <ConfirmButton title={t('ban')} onPress={() => run('ban')} />}
              <ConfirmButton title={t('resetPassword')} onPress={() => run('password')} />
              <ConfirmButton title={t('deleteAccount')} onPress={() => run('delete')} />
            </View>
          )}
        </View>
      ) : null}
    </View>
  );
}

function History() {
  const { t, lang } = useLang();
  const { data, error, loading, retry } = useFetch((signal) => getEvents({ signal }), []);
  if (error) return <ErrorState error={error} onRetry={retry} />;
  if (loading && !data) return <Loading />;
  return (
    <GlassCard>
      <View style={{ gap: 8 }}>
        {data.map((e) => (
          <View key={e.id} style={styles.row}>
            <Txt size={14} style={{ flex: 1, minWidth: 180 }}>{`${e.username} — ${t(`ev_${e.kind}`)}`}</Txt>
            <Txt variant="muted">{[when(e.at, lang), e.device, e.ip].filter(Boolean).join(' · ')}</Txt>
          </View>
        ))}
      </View>
    </GlassCard>
  );
}

export default function Admin() {
  const { t } = useLang();
  const { user } = useAuth();
  const { data, error, loading, retry } = useFetch(user?.role === 'admin' ? (signal) => getUsers({ signal }) : null, []);
  const [tab, setTab] = useState('students');
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(null);
  const [fresh, setFresh] = useState([]);
  const [failed, setFailed] = useState(null);

  const act = async (fn, showsPassword = false) => {
    setFailed(null);
    try {
      const out = await fn();
      if (showsPassword) setFresh((l) => [out, ...l]);
    } catch (e) {
      setFailed(e);
    }
    retry();
  };

  // Requests first, then banned accounts, then everybody else.
  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    const rank = (u) => (u.requests.length ? 0 : u.status === 'banned' ? 1 : 2);
    return (data || []).filter((u) => !q || `${u.name} ${u.username} ${u.phone} ${u.group}`.toLowerCase().includes(q)).sort((a, b) => rank(a) - rank(b));
  }, [data, query]);
  const waiting = (data || []).filter((u) => u.requests.length).length;

  return (
    <ScreenContainer maxWidth={920}>
      <View style={{ gap: 18 }}>
        <Txt variant="h1" size={30} accessibilityRole="header" aria-level={1}>{t('adminPage')}</Txt>
        <View style={styles.row}>
          <Button size="sm" variant={tab === 'students' ? 'primary' : 'secondary'} title={waiting ? `${t('students')} (${t('waiting', { count: waiting })})` : t('students')} onPress={() => setTab('students')} />
          <Button size="sm" variant={tab === 'history' ? 'primary' : 'secondary'} title={t('history')} onPress={() => setTab('history')} testID="tab-history" />
        </View>
        {tab === 'history' ? <History /> : (
          <>
            {fresh.length ? <Passwords list={fresh} onClose={() => setFresh([])} /> : null}
            <AddStudents onDone={(rows) => { setFresh((l) => [...rows, ...l]); retry(); }} />
            {error ? <ErrorState error={error} onRetry={retry} /> : null}
            {!data && loading ? <Loading /> : null}
            {data ? (
              <GlassCard>
                <View style={{ gap: 12 }}>
                  <Field label={t('searchStudents')} value={query} onChangeText={setQuery} testID="search" />
                  {failed ? <Notice tone="danger">{errorText(failed, t)}</Notice> : null}
                  <View>
                    {list.map((u) => <Student key={u.id} user={u} act={act} open={open === u.id} onToggle={() => setOpen(open === u.id ? null : u.id)} />)}
                  </View>
                </View>
              </GlassCard>
            ) : null}
          </>
        )}
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, alignItems: 'center' },
  grow: { flexGrow: 1, flexBasis: 220 },
  box: { borderWidth: 1, borderRadius: 12, padding: 12, gap: 10 },
  student: { borderTopWidth: 1 },
  studentHead: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, minHeight: 60, paddingVertical: 10 },
});
