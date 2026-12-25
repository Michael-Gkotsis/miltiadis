import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { COLUMNS } from './build-area.ts';

test(
  'every property that is fetched has its type set before the first feature is read',
  { tags: ['format'] },
  () => {
    const script = join(import.meta.dirname, '../../../../packs/sample-public-01.fetch.py');
    const written = /\n {4}properties = \{\n(.*?)\n {4}\}/s.exec(readFileSync(script, 'utf8'))?.[1];
    const names = [...(written ?? '').matchAll(/^ {8}'(\w+)':/gm)].map(([, name]) => name);
    expect(Object.keys(COLUMNS.properties)).toEqual(names);
    expect(COLUMNS.properties.ele).toBeTypeOf('number');
  },
);
