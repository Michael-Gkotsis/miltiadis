import type { Settings } from '@miltiadis/domain';
import type { i18n as I18n } from 'i18next';

/** Puts the Greek messages in `i18n`; their chunk is loaded at the first call. */
async function addGreek(i18n: I18n): Promise<void> {
  const { EL } = await import('./resources-el.ts');
  for (const [namespace, messages] of Object.entries(EL)) {
    i18n.addResourceBundle('el', namespace, messages);
  }
}

/**
 * Keeps the language of the messages and the `lang` of `root` on the `ui.locale` setting: now, and
 * after each change. A setting that cannot be read leaves both as they are. Returns the stop.
 */
export function followLocale(i18n: I18n, settings: Settings, root: { lang: string }): () => void {
  let latest = 0;
  const apply = async (): Promise<void> => {
    latest += 1;
    const own = latest;
    const locale = await settings.get('ui.locale');
    if (!locale.ok) return;
    if (locale.value === 'el') await addGreek(i18n);
    // Chosen anew while the messages were on their way.
    if (own !== latest) return;
    await i18n.changeLanguage(locale.value);
    root.lang = locale.value;
  };
  void apply();
  return settings.subscribe((key) => {
    if (key === 'ui.locale') void apply();
  });
}
