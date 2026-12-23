import { expect, test } from 'vitest';
import { bundleProblems, licenceProblems, readLists, type Licensed } from './report.ts';

const SHIPPED = new Set([
  'react@19.3.1',
  'a@1.0.0',
  'lightningcss@1.0.0',
  'maplibre-gl@6.21.0',
  'vite@8.4.2',
]);

const at = (name: string, licence: string): Licensed => ({ name, version: '1.0.0', licence });

test(
  'a licence that is not allowed where a package goes, or that cannot be read, fails',
  { tags: ['security'] },
  () => {
    const lists = readLists();
    // Allowed: an OR with one listed side, and a development licence on a package that is named for it.
    const fine = [
      at('a', '(GPL-3.0-only OR MIT) AND (Apache-2.0 OR WTFPL)'),
      at('axe-core', 'MPL-2.0'),
      at('dev', 'WTFPL OR ISC'),
    ];
    expect(licenceProblems(fine, SHIPPED, lists)).toEqual([]);
    const faults = [
      at('lightningcss', 'MPL-2.0'), // named for it, but here it ships
      at('a', 'MIT AND GPL-3.0-only'), // AND needs both
      at('a', 'MIT AND (MIT'),
      at('dev', ''),
      at('dev', 'SEE LICENSE IN LICENSE.md'),
      at('dev', 'Apache-2.0 WITH LLVM-exception'), // the exception is part of the term
      at('left-pad', 'MPL-2.0'), // not named for this licence
      at('left-pad', 'WTFPL'),
    ];
    for (const fault of faults) {
      expect(licenceProblems([fault], SHIPPED, lists), fault.licence).toHaveLength(1);
    }
  },
);

test(
  'a module of a package that does not ship, found in the bundle, fails the packaging',
  { tags: ['security'] },
  () => {
    // Folders as pnpm lays them out; the package in each is read through `keyAt`.
    const store = '/repo/node_modules/.pnpm';
    const keys: Readonly<Record<string, string>> = {
      [`${store}/react@19.3.1/node_modules/react`]: 'react@19.3.1',
      [`${store}/maplibre-gl@6.21.0_x/node_modules/maplibre-gl`]: 'maplibre-gl@6.21.0',
      [`${store}/axe-core@4.14.1/node_modules/axe-core`]: 'axe-core@4.14.1',
    };
    const keyAt = (folder: string): string => keys[folder] ?? folder;
    const bundled = [
      `${store}/react@19.3.1/node_modules/react/index.js`,
      // As Windows names it, with a query of the build.
      `${store}/maplibre-gl@6.21.0_x/node_modules/maplibre-gl/dist/maplibre-gl.mjs?url`.replaceAll(
        '/',
        '\\',
      ),
      '\0vite/preload-helper.js',
    ];
    expect(bundleProblems(bundled, SHIPPED, keyAt)).toEqual([]);
    for (const stray of [
      `${store}/axe-core@4.14.1/node_modules/axe-core/axe.js`,
      '\0some-plugin/helper.js',
    ]) {
      expect(bundleProblems([...bundled, stray], SHIPPED, keyAt), stray).toHaveLength(1);
    }
    expect(bundleProblems([], SHIPPED, keyAt)).toHaveLength(1);
  },
);
