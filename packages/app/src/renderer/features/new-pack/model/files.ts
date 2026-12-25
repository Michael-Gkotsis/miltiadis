/**
 * The files of a planner as main read them: which can be used, what is filled in from them beforehand, and
 * the reading itself (M2 plan 1.6, 4.16).
 *
 * @remarks
 * Owns: `FilesState` with its reading, which a new pack (`new-pack.ts`) and better heights for an open one
 * (`add-heights.ts`) share, and the rough figures for what a file does not state.
 * Does not own: reading what a file holds (main) or what is made of the files.
 * Runs in: Electron renderer.
 */
import type { Api, NewPackFile } from '@/shared/api/index.ts';
import type { Box } from './area.ts';

/** A file that a pack can use. */
export type UsableFile = Exclude<NewPackFile, { kind: 'unusable' }>;
/** A file with heights. */
export type HeightsFile = Extract<NewPackFile, { kind: 'heights' }>;
/** What is said about the origin of a file. */
export type Source = UsableFile['source'];

/** From where heights are measured, as a manifest writes it; the choices for a file that does not say. */
export const DATUMS = [
  'EPSG:5714',
  'EPSG:5716',
  'EPSG:3855',
  'EPSG:5773',
  'EPSG:5621',
  'WGS84-ellipsoid',
] as const;
/** One of the offered references. */
export type Datum = (typeof DATUMS)[number];

/** What main puts for a file whose licence is not known. */
const NOT_STATED = 'Not stated';

/** The picture's width in pixels. */
export const PICTURE_WIDTH = 960;

/** The picture of the heights, and the ground it shows. */
export interface Picture {
  readonly view: Box;
  readonly width: number;
  readonly height: number;
  readonly rgba: Uint8Array;
}

/** The files that were added so far. */
export interface FilesState {
  /** In the order they were added. */
  readonly files: readonly NewPackFile[];
  /** How far main is with reading; `null` while it reads none. */
  readonly reading: { readonly done: number; readonly total: number } | null;
  /** The last files could not be read at all. */
  readonly readFailure: 'tools-missing' | 'failed' | null;
}

export const NO_FILES: FilesState = { files: [], reading: null, readFailure: null };

/** What the list of files calls. */
export interface FilesModel {
  readonly chooseFiles: () => Promise<void>;
  readonly remove: (id: number) => void;
}

/** The files that a pack can use. */
export const usableOf = (files: readonly NewPackFile[]): UsableFile[] =>
  files.filter((file): file is UsableFile => file.kind !== 'unusable');

/** The files with heights, the finest first. */
export const heightsOf = (files: readonly NewPackFile[]): HeightsFile[] =>
  files
    .filter((file): file is HeightsFile => file.kind === 'heights')
    .sort((a, b) => a.cellMm - b.cellMm);

/** The files with the finest cells. */
export function finestOf(files: readonly NewPackFile[]): HeightsFile[] {
  const heights = heightsOf(files);
  return heights.filter(({ cellMm }) => cellMm === heights[0]?.cellMm);
}

export const boxOf = ({ box }: UsableFile): Box => box;

/** The files whose licence nobody stated yet. */
export const unstatedOf = (files: readonly NewPackFile[]): UsableFile[] =>
  usableOf(files).filter(({ source }) => ['', NOT_STATED].includes(source.licence.trim()));

/** The typed error in whole millimetres; `null` when it is none that a pack can have. */
export function errorMm(text: string): number | null {
  const typed = text.trim().replace(',', '.');
  if (!/^\d+(\.\d*)?$|^\.\d+$/.test(typed)) return null;
  const mm = Math.round(Number(typed) * 1000);
  return mm >= 1 && mm <= 100_000 ? mm : null;
}

/**
 * What is filled in for the error of heights with these cells when the publisher states none, in
 * millimetres: a rough figure for laser scans, for heights from photographs and for the world-wide ones
 * of 30 m. The planner sees it before the build and can change it.
 */
export function likelyErrorMm(cellMm: number): number {
  if (cellMm <= 2000) return 500;
  return cellMm <= 10_000 ? 2000 : 4000;
}

/** `kria_north_1m.zip › dem.tif` becomes `kria north 1m`. */
export function nameFrom(fileName: string): string {
  const [first = ''] = fileName.split(' › ');
  return first
    .replace(/(\.[a-z0-9]{1,5}){1,2}$/i, '')
    .replace(/[_\s]+/g, ' ')
    .trim()
    .slice(0, 100);
}

/** From where heights are measured that do not say so, as a first answer. */
export const likelyDatum = ({ crs }: HeightsFile): Datum =>
  crs.includes('Greek Grid') ? 'EPSG:5716' : 'EPSG:5714';

/**
 * Reads files by `call` into the state behind `get` and `set`, one reading at a time. `round` is raised
 * when the files are forgotten: an answer that comes after that is about nothing any more.
 */
export async function readInto(
  call: () => ReturnType<Api['newPack']['chooseFiles']>,
  get: () => FilesState,
  set: (change: Partial<FilesState>) => void,
  round: () => number,
): Promise<void> {
  if (get().reading !== null) return;
  const mine = round();
  set({ reading: { done: 0, total: 0 }, readFailure: null });
  const reply = await call();
  if (mine !== round()) return;
  set({ reading: null });
  if (reply.ok) {
    const { files } = get();
    const known = new Set(files.map(({ id }) => id));
    set({ files: [...files, ...reply.value.files.filter(({ id }) => !known.has(id))] });
  } else if (reply.error.code !== 'user.cancelled') {
    const isMissing = reply.error.code === 'new-pack.tools-missing';
    set({ readFailure: isMissing ? 'tools-missing' : 'failed' });
  }
}
