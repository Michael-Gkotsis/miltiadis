import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { expect, test } from 'vitest';

const app = new URL('../../../app/', import.meta.url);
const read = (path: URL): string => readFileSync(path, 'utf8');
const squeezed = (css: string): string => css.replace(/\s+/g, ' ');

/** The source of `usePress` in the React Aria that the application's components resolve. */
function pressSource(): string {
  const fromApp = createRequire(fileURLToPath(new URL('package.json', app)));
  const button = fromApp.resolve('react-aria-components/Button');
  const entry = createRequire(button).resolve('react-aria/usePress');
  return read(new URL('../private/interactions/usePress.mjs', pathToFileURL(entry)));
}

// The application never lets the library add its style, so a rule the library changes would be lost
// without a sound.
test(
  'the page holds the id that stops React Aria injecting a style, and our stylesheet holds its rule',
  { tags: ['security'] },
  () => {
    const source = pressSource();
    const id = /STYLE_ID = '([^']+)'/.exec(source)?.[1] ?? 'no id found';
    const attribute = /PRESSABLE_ATTRIBUTE = '([^']+)'/.exec(source)?.[1] ?? 'no attribute found';
    const injected = /style\.textContent = `([^`]*)`/.exec(source)?.[1] ?? 'no text found';
    // What is inside `@layer { }`, with the attribute's name written in.
    const rule = injected
      .replace(/\$\{[^}]+\}/, attribute)
      .trim()
      .replace(/^@layer \{|\}$/g, '')
      .trim();
    expect(read(new URL('src/renderer/index.html', app))).toContain(
      `<template id="${id}"></template>`,
    );
    expect(squeezed(read(new URL('src/renderer/app/styles/base.css', app)))).toContain(
      squeezed(rule),
    );
  },
);
