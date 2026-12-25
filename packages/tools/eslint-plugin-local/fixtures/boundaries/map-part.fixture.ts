// @path packages/app/src/renderer/widgets/map-canvas/ui/map-canvas.ts
// Fixture of local/map-part: the map part never imports the tactical part, not even a type.
// @fails local/map-part tactical
import { a } from '@/entities/unit/index.ts';
// @fails local/map-part tactical
import type { B } from '@/entities/scenario/index.ts';
// @fails local/map-part tactical
import { c } from '../unit-layer/layer.ts';
// @fails local/map-part tactical
export { d } from '@/features/draw-graphic/index.ts';
// @fails local/map-part tactical
export * from '@/widgets/coa-cards/index.ts';
// @fails local/map-part tactical
export const lazy = await import('@/app/tactical/index.ts');
// @fails local/map-part tactical
export type E = import('@miltiadis/symbology').Thing;
import { f } from '@/entities/map-project/index.ts';
import { g } from '../model/units-of-length.ts';
export { a, c, f, g };
export type { B };

// @path packages/app/src/renderer/app/workspace-slots.ts
export const joined = await import('./tactical/index.ts');
// @fails local/map-part tactical
import { a } from './tactical/index.ts';
export { a };

// @path packages/app/src/renderer/app/tactical/index.ts
import { a } from '@/entities/unit/index.ts';
import { b } from '@/entities/map-project/index.ts';
import type { C } from '@miltiadis/symbology';
export { a, b };
export type { C };

// @path packages/app/src/renderer/widgets/map-canvas/unit-layer/layer.ts
import { a } from '@/entities/unit/index.ts';
export { a };
