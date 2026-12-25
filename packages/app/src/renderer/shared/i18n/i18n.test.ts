import { createMemorySettings } from '@miltiadis/domain/testing';
import { IntlMessageFormat } from 'intl-messageformat';
import { expect, test, vi } from 'vitest';
import { createI18n } from './create-i18n.ts';
import { followLocale } from './follow-locale.ts';
import { EL } from './resources-el.ts';
import { EN as EN_FIRST } from './resources.ts';
import { EN_WORKSPACE } from './resources-workspace.ts';

const EN = { ...EN_FIRST, ...EN_WORKSPACE };

/** The test-only Greek messages (M0 plan 3.11, 10.2), by path; no bundle of the application holds them. */
const GREEK = import.meta.glob<Record<string, unknown>>(
  '../../../../e2e/fixtures/locales/el/*.json',
  { eager: true, import: 'default' },
);
const namespaceOf = (path: string): string =>
  path.slice(path.lastIndexOf('/') + 1, -'.json'.length);

/** Every message text of a tree of messages. */
const texts = (tree: unknown): string[] =>
  typeof tree === 'string' ? [tree] : Object.values(tree as object).flatMap(texts);

// slow: this test comes first, so it pays for loading the message plugin and parses every message.
test('every message of every locale file is valid ICU', { tags: ['format', 'slow'] }, () => {
  // The plugin shows the raw source of a message it cannot parse: a planner would read the syntax.
  const files = [...Object.values(EN), ...Object.values(EL), ...Object.values(GREEK)];
  for (const message of files.flatMap(texts)) {
    expect.soft(() => new IntlMessageFormat(message, 'en'), message).not.toThrow();
  }
});

// `slow` (test-strategy Rule 4): about 120 ms against the 50 ms cap of a unit test, most of it the first
// load of the message plugin.
test(
  'with ui.locale el, Greek messages take Greek plurals, a select and a decimal comma, and lang says el',
  { tags: ['format', 'slow'] },
  async () => {
    const i18n = createI18n();
    for (const [path, messages] of Object.entries(GREEK)) {
      i18n.addResourceBundle('el', namespaceOf(path), messages);
    }
    const settings = createMemorySettings({ 'ui.locale': 'el' });
    const root = { lang: 'en' };
    const stop = followLocale(i18n, settings, root);
    await vi.waitFor(() => {
      expect(root.lang).toBe('el');
    });

    // The expectations of M0 plan 10.2.
    const t = i18n.getFixedT(null, 'diagnostics-panel');
    expect([
      t('probe.workers', { count: 1 }),
      t('probe.workers', { count: 2 }),
      t('probe.graphics', { graphicsClass: 'software' }),
      t('probe.readSpeed', { mibPerSecond: 1234.5 }),
    ]).toEqual(['1 νήμα εργασίας', '2 νήματα εργασίας', 'Γραφικά με λογισμικό', '1.234,5 MiB/s']);
    // A namespace with no Greek file shows the English text: the product has no Greek until M3.
    expect(i18n.t('graphics.retry')).toBe('Retry');

    await settings.set('ui.locale', 'en');
    await vi.waitFor(() => {
      expect(root.lang).toBe('en');
    });
    expect(i18n.t('diagnostics-panel:probe.workers', { count: 2 })).toBe('2 worker threads');
    stop();
  },
);

test(
  'a Greek message file holds the keys of the English one, no more',
  { tags: ['format'] },
  () => {
    // A key that the Greek file misses shows English in a Greek dialog, and nothing else says so.
    const keys = (tree: unknown, at: string): string[] =>
      typeof tree === 'string'
        ? [at]
        : Object.entries(tree as object).flatMap(([key, child]) => keys(child, `${at}.${key}`));
    for (const [namespace, messages] of Object.entries(EL)) {
      const english = EN[namespace as keyof typeof EL];
      expect.soft(keys(messages, namespace), namespace).toEqual(keys(english, namespace));
    }
  },
);
