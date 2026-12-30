import { createElement, useState } from 'react';
import { Platform, StyleSheet, TextInput, View } from 'react-native';
import { useTheme } from '../theme/ThemeProvider';
import { useLang } from '../i18n/LanguageProvider';
import { layout, radius } from '../theme/tokens';
import { Icon } from './Icon';
import { AR_FONTS, Txt } from './Txt';

/** Labelled text input. <Field label={t('username')} value={v} onChangeText={setV} secureTextEntry ltr /> (ltr: codes and passwords) */
export function Field({ label, ltr = false, style, multiline, ...rest }) {
  const { colors } = useTheme();
  const { isRTL } = useLang();
  const [focus, setFocus] = useState(false);
  const rtl = isRTL && !ltr;
  return (
    <View style={[{ gap: 6 }, style]}>
      <Txt variant="label" size={14}>
        {label}
      </Txt>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={colors.muted}
        multiline={multiline}
        {...rest}
        onFocus={() => setFocus(true)}
        onBlur={() => setFocus(false)}
        style={[
          styles.input,
          { color: colors.heading, borderColor: focus ? colors.accent : colors.glassLine, backgroundColor: colors.chip, textAlign: rtl ? 'right' : 'left', writingDirection: rtl ? 'rtl' : 'ltr' },
          isRTL && !rest.secureTextEntry && { fontFamily: AR_FONTS.regular },
          multiline && { minHeight: 96, paddingTop: 10, textAlignVertical: 'top' },
          Platform.OS === 'web' && { outlineStyle: 'none' },
        ]}
      />
    </View>
  );
}

/** Message box inside a card. tone: 'info' | 'danger' */
export function Notice({ tone = 'info', children }) {
  const { colors } = useTheme();
  const bad = tone === 'danger';
  return (
    <View
      accessibilityRole="alert"
      style={[styles.notice, { backgroundColor: bad ? colors.dangerSoft : colors.accentSoft, borderColor: bad ? colors.dangerLine : colors.accentLine }]}
    >
      <Icon name={bad ? 'alert' : 'info'} size={20} color={bad ? colors.danger : colors.accent} />
      <Txt size={14} style={{ flex: 1 }}>
        {children}
      </Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  // 16px stops phones from zooming in on focus
  input: { minHeight: layout.minTouch + 2, borderWidth: 1, borderRadius: radius.md, paddingHorizontal: 12, fontSize: 16 },
  notice: { flexDirection: 'row', gap: 10, borderWidth: 1, borderRadius: radius.md, padding: 12, alignItems: 'flex-start' },
});

/** Groups inputs. On the web it is a real <form>, so browsers offer to save and fill in the password. */
export function Form({ children, gap = 16 }) {
  if (Platform.OS !== 'web') return <View style={{ gap }}>{children}</View>;
  return createElement('form', { onSubmit: (e) => e.preventDefault(), style: { display: 'flex', flexDirection: 'column', gap, margin: 0 } }, children);
}
