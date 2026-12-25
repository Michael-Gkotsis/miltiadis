/**
 * What a pack of a planner's files would be before it is built: its zone and sides, its size on the disk
 * and the time that it takes.
 *
 * @remarks
 * Owns: `estimatePack` and the measured costs it adds up.
 * Does not own: the frame (`../steps/frame.ts`) or the free space.
 * Runs in: Node 24 and 26, and an Electron utility process.
 *
 * The figures are rough on purpose: how rugged the ground is changes a size by half, and a slower computer
 * takes longer. They are there to tell a minute from an hour and 100 MB from 10 GB.
 */
import { statSync } from 'node:fs';
import { frame } from '../steps/frame.ts';
import type { Box, InspectedFile } from './inspect.ts';

/** What is known of a pack before it is built. */
export interface PackEstimate {
  readonly utmZone: number;
  readonly widthM: number;
  readonly heightM: number;
  readonly packBytes: number;
  /** Needed while it is built, the pack included. */
  readonly workBytes: number;
  readonly seconds: number;
}

/**
 * Measured on packs of 1.5 to 84 million cells (M02-T26): bytes and seconds for each cell of heights. The
 * time is half as long again as measured, for a slower computer.
 */
const HEIGHTS = { packBytes: 2.3, workBytes: 9, seconds: 1.8e-6 } as const;
/** For each square metre: the contours and the map of coarse heights. */
const GROUND = { packBytes: 0.01, workBytes: 0.02, seconds: 4e-9 } as const;
/** The same for each pixel of a picture. */
const PICTURE = { packBytes: 0.35, workBytes: 3, seconds: 0.25e-6 } as const;
/** For each byte of a file of map features inside the area. */
const FEATURES = { packBytes: 0.5, workBytes: 3, seconds: 0.2e-6 } as const;
const START_SECONDS = 4;

/** The part of `own` that lies in `area`, from 0 to 1. */
function shareIn(own: Box, area: Box): number {
  const along = (low: number, high: number): number => {
    const [from, to] = [own[low] ?? 0, own[high] ?? 0];
    const inside = Math.min(to, area[high] ?? 0) - Math.max(from, area[low] ?? 0);
    return to > from ? Math.max(0, inside) / (to - from) : Number(inside >= 0);
  };
  return along(0, 2) * along(1, 3);
}

/**
 * The estimate for a pack of `files` in `area`; `null` when no pack can have this area: it is over 100 km
 * long, or no file has heights in it.
 */
export function estimatePack(files: readonly InspectedFile[], area: Box): PackEstimate | null {
  const [minLon, minLat, maxLon, maxLat] = area;
  const framing = frame({ extent: { minLon, minLat, maxLon, maxLat }, utmZone: 'auto' });
  if (!framing.ok) return null;
  const { utmZone, widthM, heightM } = framing.value.frame;
  const squareMm = widthM * heightM * 1e6;
  const total = { packBytes: 2_000_000, workBytes: 0, seconds: START_SECONDS };
  const add = (
    cost: typeof HEIGHTS | typeof GROUND | typeof PICTURE | typeof FEATURES,
    amount: number,
  ): void => {
    total.packBytes += cost.packBytes * amount;
    total.workBytes += cost.workBytes * amount;
    total.seconds += cost.seconds * amount;
  };
  add(GROUND, widthM * heightM);
  let finest = Infinity;
  let picture = Infinity;
  for (const file of files) {
    if (file.kind === 'unusable') continue;
    const share = shareIn(file.box, area);
    if (share === 0) continue;
    if (file.kind === 'heights') finest = Math.min(finest, file.cellMm);
    else if (file.kind === 'picture') picture = Math.min(picture, file.cellMm);
    else add(FEATURES, statSync(file.path).size * share);
  }
  if (finest === Infinity) return null;
  // The builder makes no cells below a metre (`../steps/dem-utm.ts`).
  add(HEIGHTS, squareMm / Math.max(1000, finest) ** 2);
  if (picture < Infinity) add(PICTURE, squareMm / picture ** 2);
  return {
    utmZone,
    widthM,
    heightM,
    packBytes: Math.round(total.packBytes),
    workBytes: Math.round(total.workBytes + total.packBytes),
    seconds: Math.round(total.seconds),
  };
}
