/**
 * Whether the tool in hand has only begun: a fast press lets go of its key at the first point (ADR-0087).
 *
 * @remarks
 * Owns: that rule, over the state of both sets of tools.
 * Does not own: what follows from it (`borrow-tool.ts`).
 * Runs in: Electron renderer.
 */
import { canFinish, type MeasureSession } from '@/features/measure/index.ts';
import type { TerrainTools } from '@/features/terrain-tools/index.ts';

type Terrain = ReturnType<TerrainTools['store']['getState']>;
type Draft = ReturnType<MeasureSession['store']['getState']>['draft'];

export function hasOnlyBegun(
  tool: Terrain['tool'],
  places: Pick<Terrain['places'], 'line' | 'held'>,
  draft: Draft,
): boolean {
  if (tool === null) return draft.points.length > 0 && !canFinish(draft);
  // A place that was picked up waits for the tap that says where it goes.
  return places.held !== null || (tool !== 'view' && places.line?.b === null);
}
