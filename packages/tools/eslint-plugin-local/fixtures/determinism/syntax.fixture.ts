// @path packages/terrain/src/syntax.ts
// Fixture of the order and locale bans of the determinism block.
// @fails no-restricted-syntax Iterate a sorted key array
for (const key in {}) { void key; }
// @fails no-restricted-syntax Sorting needs an explicit comparator
export const a = [2, 1].sort();
// @fails no-restricted-syntax Sorting needs an explicit comparator
export const b = [2, 1].toSorted();
export const sorted = [2, 1].sort((x, y) => x - y);
// @fails no-restricted-syntax Locale and Unicode-version dependent
export const c = 'a'.localeCompare('b');
// @fails no-restricted-syntax Locale and Unicode-version dependent
export const d = (1).toLocaleString();
// @fails no-restricted-syntax Locale and Unicode-version dependent
export const e = 'a'.normalize();
// @fails no-restricted-syntax Dynamic import
export const f = await import('./other.ts');
// @fails no-restricted-syntax Dynamic import
export const g = require('./other.ts');
