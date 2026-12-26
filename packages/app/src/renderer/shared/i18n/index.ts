/**
 * The message catalogue of the renderer (M0 plan 3.11, 8; STD-I18N-01, -02).
 *
 * @remarks
 * Owns: the public API of the `i18n` segment of `shared`: the English files (`locales/en/`, one per
 * slice), the Greek ones (`locales/el/`), the typed keys, the i18next instance with the
 * ICU plugin and the `ui.locale` follower.
 * Does not own: reading the messages (components use `useTranslation` of react-i18next), the
 * provider (`app/locale-provider.tsx`), numbers outside a message (`shared/lib`) or the words that
 * Greek uses for one thing everywhere (`docs/glossary/el-terms.csv`).
 * Runs in: Electron renderer.
 *
 * A key is written out where it is used, never built at run time (`local/static-message-key`).
 */
export { createI18n } from './create-i18n.ts';
export { followLocale } from './follow-locale.ts';
export { addWorkspaceMessages } from './resources-workspace.ts';
