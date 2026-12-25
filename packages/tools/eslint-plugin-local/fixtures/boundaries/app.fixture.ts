// @path packages/app/src/renderer/app/tactical/engines.ts
// Fixture of local/package-boundaries inside app: engine run-time code only in workers and main/probe,
// and the pack builder only in main/pack-builder. It sits in the tactical part, which may name every engine.
// @fails local/package-boundaries engineRuntime
import { a } from '@miltiadis/sim';
// @fails local/package-boundaries engineRuntime
export { b } from '@miltiadis/terrain';
// @fails local/package-boundaries engineRuntime
export const lazy = await import('@miltiadis/symbology');
import type { C } from '@miltiadis/sim';
import { type D } from '@miltiadis/sim';
export type { E } from '@miltiadis/terrain';
export type F = import('@miltiadis/sim').Thing;
import { g } from '@miltiadis/domain';
export { a, b, g };
export type { C, D };

// @path packages/app/src/workers/probe.worker.ts
import { a } from '@miltiadis/sim';
export { a };

// @path packages/app/src/main/probe/utility-entry.ts
import { a } from '@miltiadis/terrain';
export { a };

// @path packages/app/src/main/pack-builder/builder-entry.ts
import { a } from '@miltiadis/packs';
// @fails local/package-boundaries engineRuntime
import { b } from '@miltiadis/terrain';
export { a, b };

// @path packages/app/src/main/ipc/handlers/new-pack.ts
// @fails local/package-boundaries engineRuntime
import { a } from '@miltiadis/packs';
import type { B } from '@miltiadis/packs';
export { a };
export type { B };

// @path packages/app/src/renderer/shared/api/index.ts
// @fails local/package-boundaries rendererMain
import { a } from '../../../main/ipc/register.ts';
// @fails local/package-boundaries leavesPackage
import { b } from '../../../../../tools/src/index.ts';
import { c } from '../../../ipc-contract/index.ts';
export { a, b, c };

// @path packages/app/src/main/window.ts
// @fails local/package-boundaries rendererMain
import { a } from '../renderer/app/App.tsx';
import { c } from '../ipc-contract/index.ts';
export { a, c };

// @path packages/app/src/preload/index.ts
// @fails local/package-boundaries preloadContract
import { a } from '../ipc-contract/app.ts';
import { names } from '../ipc-contract/names.ts';
import { contextBridge } from 'electron';
export { a, names, contextBridge };
