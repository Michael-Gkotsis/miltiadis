import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { COLUMNS } from './build-area.ts';

test(
  'every property that is fetched has its type set before the first feature is read',
  { tags: ['format'] },
  () => {
    const script = (name: string): string =>
      readFileSync(join(import.meta.dirname, '../../../../packs', name), 'utf8');
    const written = /\n {4}properties = \{\n(.*?)\n {4}\}/s.exec(
      script('sample-public-01.fetch.py'),
    );
    const names = [...(written?.[1] ?? '').matchAll(/^ {8}'(\w+)':/gm)].map(([, name]) => name);
    const heights = /\nHEIGHTS = \{(.*?)\}/.exec(script('fetch_areas.py'));
    const added = [...(heights?.[1] ?? '').matchAll(/'(\w+)':/g)].map(([, name]) => name);
    expect(added).toHaveLength(2);
    expect(Object.keys(COLUMNS.properties)).toEqual([...names, ...added]);
    expect(COLUMNS.properties.ele).toBeTypeOf('number');
  },
);
