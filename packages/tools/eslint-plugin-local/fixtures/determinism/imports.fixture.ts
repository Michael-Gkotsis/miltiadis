// @path packages/sim/src/imports.ts
// Fixture of the import bans of the determinism block.
// @fails no-restricted-imports An engine imports no Node module
import { readFileSync } from 'node:fs';
// @fails no-restricted-imports An engine imports no Node module
import { join } from 'path';
// @fails no-restricted-imports proj4
import proj4 from 'proj4';
// @fails no-restricted-imports An engine never imports `app`
// @fails local/package-boundaries direction
import { shell } from '@miltiadis/app';
import { a } from '@miltiadis/domain';
import type { B } from '@miltiadis/terrain';
export { readFileSync, join, proj4, shell, a };
export type { B };
