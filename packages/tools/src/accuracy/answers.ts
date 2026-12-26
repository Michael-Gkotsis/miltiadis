/**
 * `accuracy:answers`: what the application says about random places of a pack, as a file that a program
 * which shares no code with it can check (M2 plan, T65).
 *
 * @remarks
 * Owns: the choice of the places, from a seed, and the file of the answers.
 * Does not own: the answers (`@miltiadis/terrain`, `@miltiadis/domain`) or the check (`check.py`).
 * Runs in: Node 24 and 26 only.
 */
import { writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import {
  bearingToMils,
  geodesicInverse,
  geodeticFromGridMm,
  GeoStatus,
  gridBearing,
  gridFromGeodetic,
  mgrsFromGeodetic,
  mgrsToText,
  packFrameOf,
  polygonArea,
  sheetGrid,
  type Geodetic,
  type PackFrame,
  type Result,
  type SheetGridId,
} from '@miltiadis/domain';
import { readManifestOf } from '@miltiadis/packs';
import type { BlockMode, GridPoint, TerrainService, ViewshedLayer } from '@miltiadis/terrain';
import { u32At } from '@miltiadis/terrain/kernels';
import { openTerrain } from '../terrain/thread-pool.ts';

/** Heights at places are one job, which holds no more. */
const PLACES = 990;
const TILE_CELLS = 512;
const SLOPE_TILES = 6;
const LINES = 60;
const SIGHTS = 1500;
const VIEWS = 4;
const VIEW_RADIUS_MM = 5_000_000;
const VIEW_SAMPLES = 1500;
const EYE_MM = 2000;
const TARGET_MM = 1000;

const must = <T>(result: Result<T, { readonly code: string }>): T => {
  if (!result.ok) throw new Error(result.error.code);
  return result.value;
};

/** A small generator (mulberry32), so that a seed gives the same places everywhere. */
function randomOf(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), state | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4_294_967_296;
  };
}

function geodeticOf(frame: PackFrame, { xMm, yMm }: GridPoint): Geodetic {
  const out = new Float64Array(2);
  if (geodeticFromGridMm(frame, xMm, yMm, out) !== GeoStatus.Ok) throw new Error('off the grid');
  return { latDeg: out[0] ?? 0, lonDeg: out[1] ?? 0 };
}

/** UNITS: millimetres. The shorter side of the pack: what is asked of a small one is as much smaller. */
const sideMmOf = ({ widthM, heightM }: PackFrame): number => Math.min(widthM, heightM) * 1000;

/** Places on the grid with their coordinates; `reachMm` keeps them that far from its edge. */
function placesOf(frame: PackFrame, random: () => number) {
  const leastMm = Math.min(100_000, sideMmOf(frame) / 50);
  const within = (sizeM: number, reachMm: number): number =>
    Math.floor(reachMm + random() * (sizeM * 1000 - 2 * reachMm));
  const at = (reachMm: number): GridPoint => ({
    xMm: within(frame.widthM, reachMm),
    yMm: within(frame.heightM, reachMm),
  });
  /** A place up to `mostMm` away from `from`, or null when that lies off the grid. */
  const near = (from: GridPoint, mostMm: number): GridPoint | null => {
    const angle = random() * 2 * Math.PI;
    const far = leastMm + random() * (mostMm - leastMm);
    const xMm = Math.floor(from.xMm + far * Math.cos(angle));
    const yMm = Math.floor(from.yMm + far * Math.sin(angle));
    const isOn = xMm >= 0 && yMm >= 0 && xMm < frame.widthM * 1000 && yMm < frame.heightM * 1000;
    return isOn ? { xMm, yMm } : null;
  };
  /** Two places at most `mostMm` apart, and at most three quarters of the pack. */
  const pair = (mostMm: number): readonly [GridPoint, GridPoint] => {
    const a = at(0);
    const b = near(a, Math.min(mostMm, 0.75 * sideMmOf(frame)));
    return b === null ? pair(mostMm) : [a, b];
  };
  return { at, pair };
}

/** Coordinates, lengths, bearings and areas, which need no heights. */
function geometryOf(frame: PackFrame, random: () => number) {
  const { at, pair } = placesOf(frame, random);
  /** `null` where the system does not reach: Greek Grid ends near Greece. */
  const gridOf = (id: SheetGridId, { latDeg, lonDeg }: Geodetic): readonly number[] | null => {
    const out = new Float64Array(4);
    const found = gridFromGeodetic(sheetGrid(id, frame.utmZone), latDeg, lonDeg, out);
    return found === GeoStatus.Ok ? [...out.subarray(0, 2)] : null;
  };
  const points = Array.from({ length: 300 }, () => {
    const place = geodeticOf(frame, at(0));
    return {
      ...place,
      utm: gridOf('wgs84-utm', place),
      ed50: gridOf('ed50-utm', place),
      greek: gridOf('ggrs87-tm87', place),
      mgrs: mgrsToText(must(mgrsFromGeodetic(place, 5)), false),
    };
  });
  const legs = Array.from({ length: 300 }, () => {
    const [a, b] = pair(30_000_000).map((place) => geodeticOf(frame, place)) as [
      Geodetic,
      Geodetic,
    ];
    const line = must(geodesicInverse(a, b));
    return {
      a,
      b,
      distanceM: line.distanceM,
      trueMils: bearingToMils(line.initial),
      gridMils: bearingToMils(must(gridBearing(a, b))),
    };
  });
  const reachMm = Math.min(5_000_000, sideMmOf(frame) / 4);
  const areas = Array.from({ length: 100 }, () => {
    const middle = at(1.2 * reachMm);
    const count = 3 + Math.floor(random() * 8);
    const corners = Array.from({ length: count }, (_, i) => {
      const angle = (2 * Math.PI * (i + random() * 0.8)) / count;
      const far = (0.04 + random()) * reachMm;
      const xMm = Math.round(middle.xMm + far * Math.cos(angle));
      const yMm = Math.round(middle.yMm + far * Math.sin(angle));
      return geodeticOf(frame, { xMm, yMm });
    });
    return { corners, measures: must(polygonArea(corners)) };
  });
  return { points, legs, areas };
}

/** Slope bands of whole tiles, at some cells of each. */
async function slopesOf(
  service: TerrainService,
  frame: PackFrame,
  { level, cellMm }: { readonly level: number; readonly cellMm: number },
  random: () => number,
) {
  const tiles = Array.from({ length: SLOPE_TILES }, () => ({
    level,
    col: Math.floor((random() * frame.widthM * 1000) / cellMm / TILE_CELLS),
    row: Math.floor((random() * frame.heightM * 1000) / cellMm / TILE_CELLS),
  }));
  const bands = must(await service.slopeTiles(tiles));
  return tiles
    .flatMap(({ col, row }, i) =>
      Array.from({ length: 500 }, () => {
        const [x, y] = [Math.floor(random() * TILE_CELLS), Math.floor(random() * TILE_CELLS)];
        const at = {
          xMm: (col * TILE_CELLS + x + 0.5) * cellMm,
          yMm: (row * TILE_CELLS + y + 0.5) * cellMm,
        };
        return { ...at, band: bands[i]?.[y * TILE_CELLS + x] };
      }),
    )
    .filter(({ xMm, yMm }) => xMm < frame.widthM * 1000 && yMm < frame.heightM * 1000);
}

/** Cells of whole viewsheds, with the least height in millimetres of a target that is seen there. */
async function viewsOf(
  service: TerrainService,
  {
    observers,
    radiusMm,
    blockMode,
  }: {
    readonly observers: readonly GridPoint[];
    readonly radiusMm: number;
    readonly blockMode: BlockMode;
  },
  random: () => number,
) {
  const views = [];
  for (const observer of observers) {
    const layers: ViewshedLayer[] = [];
    const run = service.viewshed(
      {
        observer,
        observerHeightMm: EYE_MM,
        targetHeightMm: TARGET_MM,
        radiusMm,
        blockMode,
        isCurved: true,
      },
      (layer) => layers.push(layer),
    );
    must(await run.done);
    const last = layers.findLast(({ isPreview, band }) => !isPreview && band === 0);
    if (last === undefined) throw new Error('no viewshed');
    const words = u32At(service.memory, last.offset, last.cols * last.rows);
    const cells = Array.from({ length: VIEW_SAMPLES }, () => {
      const [col, row] = [Math.floor(random() * last.cols), Math.floor(random() * last.rows)];
      return {
        xMm: (last.originCol + col + 0.5) * last.cellMm,
        yMm: (last.originRow + row + 0.5) * last.cellMm,
        word: words[row * last.cols + col],
      };
    });
    views.push({ observer, radiusMm, cellMm: last.cellMm, counts: last.counts, cells });
    for (const layer of layers) layer.release();
  }
  return views;
}

/** `accuracy:answers <pack> --out <file> [--seed 1] [--bare]`. */
export async function runAccuracyAnswers(args: readonly string[]): Promise<number> {
  const { values, positionals } = parseArgs({
    args: [...args],
    options: {
      out: { type: 'string' },
      seed: { type: 'string', default: '1' },
      bare: { type: 'boolean', default: false },
    },
    allowPositionals: true,
  });
  const [folder] = positionals;
  const seed = Number(values.seed);
  if (folder === undefined || positionals.length > 1) throw new Error('name one pack folder');
  if (values.out === undefined) throw new Error('--out names the file to write');
  if (!Number.isSafeInteger(seed)) throw new Error('--seed is a whole number');
  const manifest = readManifestOf(folder);
  if (typeof manifest === 'string') throw new Error(manifest);
  const grid = manifest.analysisGrid;
  const elevation = grid?.layers.find(({ key }) => key === 'elevation');
  if (!grid || elevation === undefined) throw new Error('the pack has no heights');
  const level = elevation.nativeLevel;
  const cellMm = grid.frame.cellMm * 2 ** level;
  const frame = packFrameOf(manifest);
  const random = randomOf(seed);
  const { at, pair } = placesOf(frame, random);
  // No file outside the pack holds the estimated heights of its buildings and trees.
  const blockMode = values.bare ? 'bare' : 'surface';
  const heights = { observerHeightMm: EYE_MM, targetHeightMm: TARGET_MM };
  const service = await openTerrain(folder, { threads: 3, kernels: 'wasm' });
  try {
    const places = Array.from({ length: PLACES }, () => at(0));
    const { groundMm } = must(await service.heightsAt(places));
    const lines = [];
    for (let i = 0; i < LINES; i += 1) {
      const [a, b] = pair(15_000_000);
      lines.push({ a, b, ...must(await service.profile({ a, b })) });
    }
    const sights = [];
    for (let i = 0; i < SIGHTS; i += 1) {
      const [a, b] = pair(12_000_000);
      const answer = must(
        await service.lineOfSight({
          a,
          b,
          ...heights,
          blockMode,
          isCurved: true,
          hasProfile: i < LINES,
        }),
      );
      const { from, to, lengthMm, dropMm, fromA, profile } = answer;
      const shown =
        profile === null ? null : { blockMm: [...profile.blockMm], lineMm: [...profile.lineMm] };
      sights.push({ from, to, lengthMm, dropMm, ...fromA, shown });
    }
    const radiusMm = Math.min(VIEW_RADIUS_MM, Math.floor(sideMmOf(frame) / 4));
    const observers = Array.from({ length: VIEWS }, () => at(radiusMm));
    const answers = {
      frame: manifest.frame,
      cellMm,
      errorMm: elevation.verticalErrorMm,
      ...heights,
      heights: places.map((place, i) => ({
        ...place,
        ...geodeticOf(frame, place),
        mm: groundMm[i],
      })),
      slopes: await slopesOf(service, frame, { level, cellMm }, random),
      lines,
      sights,
      views: await viewsOf(service, { observers, radiusMm, blockMode }, random),
      ...geometryOf(frame, random),
    };
    writeFileSync(values.out, JSON.stringify(answers));
    console.log(`accuracy:answers: wrote ${values.out}`);
    return 0;
  } finally {
    await service.dispose();
  }
}
