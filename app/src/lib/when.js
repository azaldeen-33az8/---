const locale = (lang) => (lang === 'ar' ? 'ar-IQ' : 'en-GB');

/** Date and time in the current language; '—' when there is none. */
export const when = (d, lang) => (d ? new Date(d).toLocaleString(locale(lang), { dateStyle: 'medium', timeStyle: 'short' }) : '—');

export const hour = (d, lang) => new Date(d).toLocaleTimeString(locale(lang), { timeStyle: 'short' });

/** 'Today', 'Yesterday' or the date, by the calendar of this device. */
export function day(d, lang, t) {
  const ago = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(d).setHours(0, 0, 0, 0)) / 864e5);
  return ago === 0 ? t('today') : ago === 1 ? t('yesterday') : new Date(d).toLocaleDateString(locale(lang), { dateStyle: 'medium' });
}
