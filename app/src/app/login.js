import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { requestDevice, useAuth } from '../api';
import { Button, Field, Form, GlassCard, Logo, Notice, ScreenContainer, Txt } from '../components';
import { useLang } from '../i18n';
import { errorText } from '../i18n/errors';

// Only paths inside the app: "//evil.com" and "https:" are ignored.
const safeNext = (n) => (typeof n === 'string' && /^\/(?![/\\])/.test(n) && n !== '/login' ? n : '/');

export default function Login() {
  const { t } = useLang();
  const { user, login } = useAuth();
  const router = useRouter();
  const { next } = useLocalSearchParams();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState(null);
  const [shown, setShown] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  if (user) return <Redirect href={user.mustChange ? '/account' : safeNext(next)} />;

  const run = async (fn) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };
  const submit = () => {
    if (!username.trim() || !password) return setError({ code: 'BAD_LOGIN_FORM' });
    setSent(false);
    return run(() => login(username.trim(), password));
  };
  const ask = () =>
    run(async () => {
      await requestDevice(username.trim(), password, reason);
      setSent(true);
    });
  const blocked = error?.code === 'DEVICE_BLOCKED';

  return (
    <ScreenContainer center maxWidth={440}>
      <GlassCard padding={26}>
        <Form>
          <View style={{ alignItems: 'center', gap: 8 }}>
            <Logo size={72} variant="emblem" />
            <Txt variant="h1" size={26} align="center" accessibilityRole="header" aria-level={1}>
              {t('login')}
            </Txt>
            <Txt variant="muted" align="center">
              {t('loginText')}
            </Txt>
          </View>
          <Field label={t('username')} value={username} onChangeText={setUsername} autoCapitalize="none" autoCorrect={false} autoComplete="username" onSubmitEditing={submit} testID="login-username" />
          <Field label={t('password')} value={password} onChangeText={setPassword} secureTextEntry={!shown} ltr autoCapitalize="none" autoComplete="current-password" onSubmitEditing={submit} testID="login-password" />
          <Pressable onPress={() => setShown(!shown)} accessibilityRole="checkbox" accessibilityState={{ checked: shown }} aria-checked={shown} style={{ minHeight: 32, justifyContent: 'center' }}>
            <Txt variant="label" color="accent" size={14}>
              {t(shown ? 'hidePassword' : 'showPassword')}
            </Txt>
          </Pressable>
          {error ? <Notice tone="danger">{errorText(error, t)}</Notice> : null}
          {sent ? <Notice>{t('requestSent')}</Notice> : null}
          {blocked ? (
            <>
              <Field label={t('requestReason')} value={reason} onChangeText={setReason} maxLength={300} testID="request-reason" />
              <Button title={t('askAdmin')} onPress={ask} disabled={busy} testID="request-send" />
            </>
          ) : (
            <Button title={busy ? t('loading') : t('login')} onPress={submit} disabled={busy} testID="login-submit" />
          )}
          <Button title={t('goHome')} variant="ghost" onPress={() => router.replace('/')} />
          <Txt variant="caption" align="center">
            {t('loginPrivacy')}
          </Txt>
        </Form>
      </GlassCard>
    </ScreenContainer>
  );
}
