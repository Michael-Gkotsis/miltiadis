import { resolve } from 'node:path';
import { expect, test } from 'vitest';
import { staleTables } from './gen-tables.ts';

test(
  'the committed sine and CORDIC tables, for TypeScript and Rust, are what the generator writes',
  { tags: ['hot:detmath'] },
  () => {
    expect(staleTables(resolve(import.meta.dirname, '../../../..'))).toEqual([]);
  },
);
