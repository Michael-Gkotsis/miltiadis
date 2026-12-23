import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { codePointsOfWoff2 } from './woff2-cmap.ts';

const root = new URL('../../../../', import.meta.url);
const styles = new URL('packages/app/src/renderer/app/styles/', root);
/** The product's messages and the test-only ones. */
const LOCALE_FOLDERS = [
  'packages/app/src/renderer/shared/i18n/locales/',
  'packages/app/e2e/fixtures/locales/',
];

const json = (url: URL): unknown => JSON.parse(readFileSync(url, 'utf8'));
const texts = (tree: unknown): string[] =>
  typeof tree === 'string' ? [tree] : Object.values(tree as object).flatMap(texts);

interface Font {
  readonly file: string;
  readonly family: string;
  readonly sha256: string;
}
const { fonts } = json(new URL('fonts/fonts.json', styles)) as { fonts: readonly Font[] };
const { primitive } = json(new URL('docs/design/tokens/tokens.json', root)) as {
  primitive: { fontFamily: { sans: { $value: string[] }; mono: { $value: string[] } } };
};

// `slow` (test-strategy Rule 4): about 130 ms against the 50 ms cap of a unit test; it unpacks four fonts.
test(
  'the bundled fonts are the vetted files and have a glyph for every character of every locale file',
  { tags: ['exit:M00-X14', 'slow'] },
  () => {
    const glyphs = new Map<string, Set<number>>();
    const faces = readFileSync(new URL('fonts.css', styles), 'utf8').split('@font-face');
    for (const { file, family, sha256 } of fonts) {
      const bytes = readFileSync(new URL(`fonts/${file}`, styles));
      expect.soft(createHash('sha256').update(bytes).digest('hex'), file).toBe(sha256);
      // A family name that differs from the token's would fall back without a sound.
      expect
        .soft(
          faces.filter((face) => face.includes(`/${file}'`) && face.includes(family)),
          `an @font-face for ${file}`,
        )
        .toHaveLength(1);
      const own = codePointsOfWoff2(bytes);
      // A character counts for a family only when each of its weights has it.
      const shared = glyphs.get(family);
      glyphs.set(
        family,
        shared === undefined ? own : new Set([...shared].filter((c) => own.has(c))),
      );
    }

    // JetBrains Mono has no Greek Extended; that text falls back to Inter (shared decisions 3.8).
    const { sans, mono } = primitive.fontFamily;
    expect(sans.$value[0]).toBe('Inter');
    expect(mono.$value.slice(0, 2)).toEqual(['JetBrains Mono', 'Inter']);

    const files = LOCALE_FOLDERS.flatMap((folder) =>
      readdirSync(new URL(folder, root), { recursive: true, encoding: 'utf8' })
        .filter((name) => name.endsWith('.json'))
        .map((name) => folder + name.replaceAll('\\', '/')),
    );
    expect(files.length).toBeGreaterThan(0);
    let missing: string | undefined;
    for (const file of files) {
      for (const character of texts(json(new URL(file, root))).join('')) {
        const code = character.codePointAt(0) ?? 0;
        if (code < 0x20) continue; // line breaks and tabs draw nothing
        for (const stack of [sans.$value, mono.$value]) {
          if (stack.some((family) => glyphs.get(family)?.has(code) === true)) continue;
          missing ??= `U+${code.toString(16).toUpperCase().padStart(4, '0')} "${character}" in ${file} has no glyph in ${stack.join(', ')}`;
        }
      }
    }
    expect(missing).toBeUndefined();
  },
);
