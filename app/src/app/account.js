import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { saveProfile, useAuth } from '../api';
import { Button, Field, Form, GlassCard, Notice, ScreenContainer, Txt } from '../components';
import { useLang } from '../i18n';
import { errorText } from '../i18n/errors';
import { useTheme } from '../theme/ThemeProvider';

/** Details, username and password. The first page after login until it is filled in; later it is "My account". */
export default function Account() {
  const { user } = useAuth();
  return user ? <Profile user={user} /> : null;
}

function Profile({ user }) {
  const { t } = useLang();
  const { colors } = useTheme();
  const { setUser, canStudy, logout } = useAuth();
  const router = useRouter();
  const student = user.role === 'student';
  const [form, setForm] = useState({ name: user.name, phone: user.phone || '', group: user.group || '', username: user.username, current: '', next: '', again: '' });
  const [error, setError] = useState(null);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const set = (key) => (value) => {
    setDone(false);
    setForm((f) => ({ ...f, [key]: value }));
  };
  const needsCurrent = user.mustChange || Boolean(form.next) || form.username.trim() !== user.username;

  const save = async () => {
    if (busy) return;
    setDone(false);
    if (form.next !== form.again) {
      setError({ code: 'PASSWORD_MISMATCH' });
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const { again, ...details } = form;
      const saved = await saveProfile(details);
      setUser(saved);
      if (!canStudy) {
        router.replace(student ? '/' : '/admin');
        return;
      }
      setForm((f) => ({ ...f, name: saved.name, phone: saved.phone, group: saved.group, username: saved.username, current: '', next: '', again: '' }));
      setDone(true);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };

  const section = [styles.section, { borderTopColor: colors.glassLine }];
  return (
    <ScreenContainer center maxWidth={520}>
      <GlassCard padding={26}>
        <Form>
          <Txt variant="h1" size={26} accessibilityRole="header" aria-level={1}>
            {t(canStudy ? 'account' : 'completeProfile')}
          </Txt>
          {canStudy ? null : <Txt variant="muted">{t(student ? 'completeProfileText' : 'completeAdminText')}</Txt>}
          <Field label={t('fullName')} value={form.name} onChangeText={set('name')} maxLength={120} autoComplete="name" testID="pf-name" />
          {student ? (
            <>
              <Field label={t('phone')} value={form.phone} onChangeText={set('phone')} maxLength={25} ltr inputMode="tel" autoComplete="tel" testID="pf-phone" />
              <Field label={t('group')} value={form.group} onChangeText={set('group')} maxLength={30} testID="pf-group" />
              <Txt variant="caption">{t('profilePrivacy')}</Txt>
            </>
          ) : null}
          <View style={section}>
            <Txt variant="h3" size={18} accessibilityRole="header" aria-level={2}>{t('loginDetails')}</Txt>
            <Txt variant="muted">{t(user.mustChange ? 'loginDetailsFirst' : 'loginDetailsText')}</Txt>
          </View>
          <Field label={t('username')} value={form.username} onChangeText={set('username')} maxLength={60} autoCapitalize="none" autoCorrect={false} autoComplete="username" testID="pf-username" />
          <Field label={t('currentPassword')} value={form.current} onChangeText={set('current')} secureTextEntry ltr autoComplete="current-password" testID="pw-current" />
          <Field label={t('newPassword')} value={form.next} onChangeText={set('next')} secureTextEntry ltr autoComplete="new-password" testID="pw-next" />
          <Field label={t('repeatPassword')} value={form.again} onChangeText={set('again')} secureTextEntry ltr autoComplete="new-password" onSubmitEditing={save} testID="pw-again" />
          {student ? <Txt variant="caption">{t('deviceRule')}</Txt> : null}
          {error ? <Notice tone="danger">{errorText(error, t)}</Notice> : null}
          {done ? <Notice>{t('profileSaved')}</Notice> : null}
          <Button title={t(busy ? 'loading' : 'save')} onPress={save} disabled={busy || (needsCurrent && !form.current) || (user.mustChange && !form.next)} testID="pf-save" />
          <Button title={t('logout')} variant="ghost" onPress={logout} />
        </Form>
      </GlassCard>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  section: { borderTopWidth: 1, paddingTop: 16, marginTop: 4, gap: 4 },
});
