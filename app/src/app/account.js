import { useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { changePassword, useAuth } from '../api';
import { Button, Field, GlassCard, Notice, ScreenContainer, Txt } from '../components';
import { useLang } from '../i18n';
import { errorText } from '../i18n/errors';

/** Change password. Also the forced first step for new accounts. */
export default function Account() {
  const { t } = useLang();
  const { user, setUser, logout } = useAuth();
  const router = useRouter();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const [error, setError] = useState(null);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  if (!user) return null;

  const save = async () => {
    setDone(false);
    if (next !== again) return setError({ code: 'PASSWORD_MISMATCH' });
    setBusy(true);
    setError(null);
    try {
      const first = user.mustChange;
      setUser(await changePassword(current, next));
      setCurrent('');
      setNext('');
      setAgain('');
      if (first) router.replace(user.role === 'admin' ? '/admin' : '/');
      else setDone(true);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
    return undefined;
  };

  return (
    <ScreenContainer center maxWidth={440}>
      <GlassCard padding={26}>
        <View style={{ gap: 16 }}>
          <Txt variant="h1" size={26} accessibilityRole="header" aria-level={1}>
            {t(user.mustChange ? 'choosePassword' : 'account')}
          </Txt>
          <Txt variant="muted">{user.mustChange ? t('choosePasswordText') : `${user.name} · ${user.username}`}</Txt>
          {user.role === 'student' ? <Txt variant="caption">{t('deviceRule')}</Txt> : null}
          <Field label={t('currentPassword')} value={current} onChangeText={setCurrent} secureTextEntry ltr autoComplete="current-password" testID="pw-current" />
          <Field label={t('newPassword')} value={next} onChangeText={setNext} secureTextEntry ltr autoComplete="new-password" testID="pw-next" />
          <Field label={t('repeatPassword')} value={again} onChangeText={setAgain} secureTextEntry ltr autoComplete="new-password" onSubmitEditing={save} testID="pw-again" />
          {error ? <Notice tone="danger">{errorText(error, t)}</Notice> : null}
          {done ? <Notice>{t('passwordSaved')}</Notice> : null}
          <Button title={busy ? t('loading') : t('savePassword')} onPress={save} disabled={busy || !current || !next} testID="pw-save" />
          <Button title={t('logout')} variant="ghost" onPress={logout} />
        </View>
      </GlassCard>
    </ScreenContainer>
  );
}
