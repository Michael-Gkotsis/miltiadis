import { createMemorySettings } from '@miltiadis/domain/testing';
import { IntlMessageFormat } from 'intl-messageformat';
import { expect, test, vi } from 'vitest';
import { createI18n } from './create-i18n.ts';
import { followLocale } from './follow-locale.ts';
import { EL } from './resources-el.ts';
import { EN as EN_FIRST } from './resources.ts';
import { EN_WORKSPACE } from './resources-workspace.ts';

const EN = { ...EN_FIRST, ...EN_WORKSPACE };

/** Every message text of a tree of messages. */
const texts = (tree: unknown): string[] =>
  typeof tree === 'string' ? [tree] : Object.values(tree as object).flatMap(texts);

type Ast = ReturnType<IntlMessageFormat['getAst']>;

/** The names of the arguments of a parsed message, also of those within its choices. */
const argumentsOf = (ast: Ast): string[] =>
  ast.flatMap((part) => {
    // Plain text, and the `#` of a plural, which has no name.
    const kind: number = part.type;
    if (kind === 0 || !('value' in part)) return [];
    const inner =
      'options' in part
        ? Object.values(part.options).flatMap(({ value }) => argumentsOf(value))
        : 'children' in part
          ? argumentsOf(part.children)
          : [];
    return [part.value, ...inner];
  });

// slow: this test comes first, so it pays for loading the message plugin and parses every message.
test('every message of every locale file is valid ICU', { tags: ['format', 'slow'] }, () => {
  // The plugin shows the raw source of a message it cannot parse: a planner would read the syntax.
  const files = [...Object.values(EN), ...Object.values(EL)];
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

    await settings.set('ui.locale', 'en');
    await vi.waitFor(() => {
      expect(root.lang).toBe('en');
    });
    expect(i18n.t('diagnostics-panel:probe.workers', { count: 2 })).toBe('2 worker threads');

    // Greek takes longer to come than English, and the last choice holds.
    const taken: string[] = [];
    i18n.on('languageChanged', (language) => taken.push(language));
    await Promise.all([settings.set('ui.locale', 'el'), settings.set('ui.locale', 'en')]);
    await vi.waitFor(() => {
      expect(taken).toContain('en');
    });
    await vi.dynamicImportSettled();
    expect([i18n.language, root.lang]).toEqual(['en', 'en']);
    stop();
  },
);

test(
  'Greek has every key of the English messages, no more, and each message takes the same arguments',
  { tags: ['format'] },
  () => {
    // A key that Greek misses shows English in a Greek dialog, and an argument that it does not name
    // leaves a figure out; nothing else says so.
    const facts = (tree: unknown, at: string): string[] =>
      typeof tree === 'string'
        ? [
            `${at}: ${[...new Set(argumentsOf(new IntlMessageFormat(tree, 'en').getAst()))].sort().join(' ')}`,
          ]
        : Object.entries(tree as object).flatMap(([key, child]) => facts(child, `${at}.${key}`));
    // The guide's Greek comes in with its chapters.
    const wanted = Object.keys(EN).filter((namespace) => namespace !== 'guide');
    expect(Object.keys(EL).sort()).toEqual(wanted.sort());
    for (const [namespace, messages] of Object.entries(EL)) {
      const english = facts(EN[namespace as keyof typeof EL], namespace);
      expect.soft(facts(messages, namespace), namespace).toEqual(english);
    }
  },
);
