// @path packages/domain/src/direction.ts
// Fixture of local/package-boundaries: the direction of STD-TS-11.
// @fails local/package-boundaries direction
import { a } from '@miltiadis/terrain';
// @fails local/package-boundaries direction
export { b } from '@miltiadis/sim';
// @fails local/package-boundaries leavesPackage
import { c } from '../../terrain/src/index.ts';
import { d } from './own.ts';
import { e } from '@miltiadis/domain';
import * as z from 'zod/mini';
export { a, c, d, e, z };

// @path packages/terrain/src/direction.ts
// @fails local/package-boundaries direction
import { a } from '@miltiadis/sim';
// @fails local/package-boundaries direction
import { b } from '@miltiadis/symbology';
import { c } from '@miltiadis/domain';
export { a, b, c };

// @path packages/symbology/src/direction.ts
// @fails local/package-boundaries direction
import { a } from '@miltiadis/terrain';
import { b } from '@miltiadis/domain/testing';
export { a, b };

// @path packages/packs/src/direction.ts
// @fails local/package-boundaries direction
import { a } from '@miltiadis/sim';
// @fails local/package-boundaries direction
import { b } from '@miltiadis/app';
import { c } from '@miltiadis/domain';
import { d } from '@miltiadis/terrain';
export { a, b, c, d };

// @path packages/terrain/src/builder.ts
// @fails local/package-boundaries direction
import { a } from '@miltiadis/packs';
export { a };

// @path packages/tools/src/direction.ts
// @fails local/package-boundaries direction
import { a } from '@miltiadis/app';
// @fails local/package-boundaries direction
export type T = import('@miltiadis/app').Thing;
import { b } from '@miltiadis/sim';
import { c } from '@miltiadis/packs';
export { a, b, c };
