import { createInstance, type i18n as I18n } from 'i18next';
import ICU from 'i18next-icu';
import { EN } from './resources.ts';

/**
 * Makes the message catalogue, ready at once, in English.
 *
 * @remarks
 * A language with no file of its own shows the English texts, with that language's plural rules and
 * number format. The ICU plugin compiles a message once per language and key.
 */
export function createI18n(): I18n {
  const i18n = createInstance();
  void i18n.use(ICU).init({
    lng: 'en',
    fallbackLng: 'en',
    ns: Object.keys(EN),
    defaultNS: 'shell',
    resources: { en: EN },
    initAsync: false, // the resources are in the bundle
  });
  return i18n;
}
