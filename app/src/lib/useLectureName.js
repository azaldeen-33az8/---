import { useClasses } from '../api';
import { useLang } from '../i18n';

/** (classSlug, chapter) -> 'Physics · Chapter 3' */
export function useLectureName() {
  const { bySlug } = useClasses();
  const { t, tr } = useLang();
  return (slug, chapter) => `${bySlug[slug] ? tr(bySlug[slug].name) : slug} · ${t('chapter', { number: chapter })}`;
}
