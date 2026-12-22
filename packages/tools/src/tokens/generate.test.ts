/**
 * `pnpm tools tokens` (M00-T31; M0 plan section 8 and the exit item on the token source): the check
 * refuses a stale generated file, and the source cannot hold two different values for one colour.
 */
import { appendFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { CSS_PATH, runTokens, SOURCE_PATH, TS_PATH } from './generate.ts';

/** The smallest source with a theme colour; `hex` is what the design generators read. */
const source = (hex: string): string =>
  JSON.stringify({
    semantic: {
      themes: {
        dark: {
          bg: {
            $type: 'color',
            $value: { colorSpace: 'srgb', components: [0, 0, 0], hex },
          },
        },
      },
    },
  });

let root = '';
const writeSource = (text: string): void => {
  mkdirSync(join(root, SOURCE_PATH, '..'), { recursive: true });
  writeFileSync(join(root, SOURCE_PATH), text);
};

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'tokens-'));
  writeSource(source('#000000'));
});
afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

test('--check fails on a stale tokens.css and on a stale tokens.ts', { tags: ['format'] }, () => {
  expect(runTokens(root, []).status).toBe(0);
  expect(runTokens(root, ['--check']).status).toBe(0);

  for (const stale of [CSS_PATH, TS_PATH]) {
    appendFileSync(join(root, stale), '\n');
    const { status, output } = runTokens(root, ['--check']);
    expect.soft(status, stale).toBe(1);
    expect.soft(output.join('\n'), stale).toContain(`${stale} is stale`);
    runTokens(root, []);
  }
});

// The design generators read `hex`, the application reads `components`.
test('a colour whose hex and components differ is refused', { tags: ['format'] }, () => {
  writeSource(source('#000001'));
  expect(() => runTokens(root, [])).toThrow(/semantic\.themes\.dark\.bg.*#000001.*#000000/);
});
