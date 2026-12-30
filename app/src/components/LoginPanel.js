import { useEffect, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { requestDevice } from '../api/client';
import { useAuth } from '../api/AuthProvider';
import { errorText } from '../i18n/errors';
import { useLang } from '../i18n/LanguageProvider';
import { useTheme } from '../theme/ThemeProvider';
import { Field, Form, Notice } from './Field';
import { Button, IconButton } from './primitives';
import { Logo } from './SidePanel';
import { Txt } from './Txt';

/** The login card over the landing page. Close: button, Esc, or a click beside it. */
export function LoginPanel({ onClose }) {
  const { t } = useLang();
  const { login } = useAuth();
  const { colors } = useTheme();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState(null);
  const [shown, setShown] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  useEffect(() => {
    if (Platform.OS !== 'web') return undefined;
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey, true); // capture: text inputs keep key events to themselves
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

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
    <View style={[StyleSheet.absoluteFill, { zIndex: 10 }]} role="dialog" aria-modal aria-label={t('login')} testID="login-panel">
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled" style={{ backgroundColor: colors.backdrop }}>
        <Pressable onPress={onClose} accessible={false} tabIndex={-1} style={StyleSheet.absoluteFill} testID="login-outside" />
        <View style={[styles.card, { backgroundColor: colors.dialog, borderColor: colors.glassLine }]}>
          <View style={styles.close}>
            <IconButton icon="close" label={t('close')} onPress={onClose} size={44} iconSize={20} />
          </View>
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
            <Field label={t('username')} value={username} onChangeText={setUsername} autoCapitalize="none" autoCorrect={false} autoComplete="username" onSubmitEditing={submit} autoFocus testID="login-username" />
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
            <Txt variant="muted" align="center" testID="login-help">
              {t('noAccount')}
            </Txt>
          </Form>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', padding: 16 },
  card: { width: '100%', maxWidth: 420, borderWidth: 1, borderRadius: 20, padding: 26 },
  close: { position: 'absolute', top: 10, end: 10, zIndex: 2 },
});
