import type { i18n as I18n } from 'i18next';
import type { ReactNode } from 'react';
import { I18nProvider } from 'react-aria-components/I18nProvider';
import { I18nextProvider, useTranslation } from 'react-i18next';

/** React Aria's own texts, "Dismiss" for one, in the language of the messages. */
function AriaLocale({ children }: { readonly children: ReactNode }) {
  const { i18n } = useTranslation();
  return <I18nProvider locale={i18n.language}>{children}</I18nProvider>;
}

interface LocaleProviderProps {
  readonly i18n: I18n;
  readonly children: ReactNode;
}

/** Gives the workspace its messages and the language of everything in it. */
export function LocaleProvider({ i18n, children }: LocaleProviderProps) {
  return (
    <I18nextProvider i18n={i18n}>
      <AriaLocale>{children}</AriaLocale>
    </I18nextProvider>
  );
}
