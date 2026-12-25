import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, test } from 'vitest';

const root = fileURLToPath(new URL('../../../../', import.meta.url));
const idsIn = (text: string, form: RegExp): string[] =>
  [...text.matchAll(form)].map(([, id = '']) => id);

/** Each assumption that the code below `folder` names. */
function cited(folder: string): string[] {
  return readdirSync(root + folder, { recursive: true, encoding: 'utf8' })
    .filter((path) => /\.(?:ts|rs)$/.test(path))
    .flatMap((path) =>
      idsIn(readFileSync(`${root}${folder}/${path}`, 'utf8'), /ASSUMPTION\((TER-[^)]+)\)/g),
    );
}

// A planner reads the page to know what an answer takes for granted, so it may miss none and invent none.
test(
  'the page of the terrain assumptions names exactly those that the code applies',
  { tags: ['hot:los'] },
  () => {
    const page = readFileSync(`${root}docs/assumptions/terrain.md`, 'utf8');
    const code = ['packages/terrain/src', 'packages/domain/src', 'crates/tk-core/src'].map(cited);
    expect(idsIn(page, /^## (TER-[A-Z0-9-]+):/gm).sort()).toEqual([...new Set(code.flat())].sort());
  },
);
