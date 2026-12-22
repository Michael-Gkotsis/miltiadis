import type { Settings } from '@miltiadis/domain';
import type { i18n as I18n } from 'i18next';

/**
 * Keeps the language of the messages and the `lang` of `root` on the `ui.locale` setting: now, and
 * after each change. A setting that cannot be read leaves both as they are. Returns the stop.
 */
export function followLocale(i18n: I18n, settings: Settings, root: { lang: string }): () => void {
  const apply = async (): Promise<void> => {
    const locale = await settings.get('ui.locale');
    if (!locale.ok) return;
    await i18n.changeLanguage(locale.value);
    root.lang = locale.value;
  };
  void apply();
  return settings.subscribe((key) => {
    if (key === 'ui.locale') void apply();
  });
}
