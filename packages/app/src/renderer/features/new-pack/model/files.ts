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
import type {
  FilesPurpose,
  HeightsRole,
  IpcError,
  LayerAnswer,
  NewPack,
  NewPackFile,
  Shapes,
} from '@/shared/api/index.ts';
import { overlaps, type Box } from './area.ts';

/** A file that a pack can use. */
export type UsableFile = Exclude<NewPackFile, { kind: 'unusable' }>;
/** A file with heights. */
export type HeightsFile = Extract<NewPackFile, { kind: 'heights' }>;
/** A drawing of a CAD program. */
export type DrawingFile = Extract<NewPackFile, { kind: 'drawing' }>;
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

/** What the planner said of a file that does not say it itself. */
export interface FileAnswer {
  /** Its coordinate system, such as `EPSG:2100`. */
  readonly crs: string | null;
  /** What its shapes are. */
  readonly shapes: Shapes | null;
  /** What single layers of a drawing show; the others show what their names say. */
  readonly layers: readonly LayerAnswer[];
}

/** Why files could not be read; `files-missing` is about those of a large area that was begun. */
export type ReadFailure = 'tools-missing' | 'files-missing' | 'failed';

/** The failure that a refused call shows. */
export function readFailureOf({ code }: IpcError): ReadFailure {
  if (code === 'new-pack.tools-missing') return 'tools-missing';
  return code === 'new-pack.files-missing' ? 'files-missing' : 'failed';
}

/** The files that were added so far. */
export interface FilesState {
  /** In the order they were added. */
  readonly files: readonly NewPackFile[];
  /** By the number of the file. */
  readonly answers: Readonly<Partial<Record<number, FileAnswer>>>;
  /** How far main is with reading; `null` while it reads none. */
  readonly reading: {
    readonly done: number;
    readonly total: number;
    /** The file that is read again with an answer; another answer to it waits for that. */
    readonly again?: number;
  } | null;
  /** The last files could not be read at all. */
  readonly readFailure: ReadFailure | null;
  /** More files were added than one pack takes; those beyond are not in the list. */
  readonly isCut: boolean;
}

/** Whether the window offers this reference. */
export const isDatum = (text: string): text is Datum => DATUMS.some((datum) => datum === text);

export const NO_FILES: FilesState = {
  files: [],
  answers: {},
  reading: null,
  readFailure: null,
  isCut: false,
};

/** What the list of files calls. */
export interface FilesModel {
  readonly chooseFiles: () => Promise<void>;
  readonly remove: (id: number) => void;
  /** Says of a file what it does not say itself; main reads it again. */
  readonly answer: (id: number, change: Partial<FileAnswer>) => Promise<void>;
}

/** The numbers of the files in the list. */
export const idsOf = ({ files }: FilesState): number[] => files.map(({ id }) => id);

/** The layers of a drawing that are used. */
export const usedLayersOf = ({ layers }: DrawingFile): DrawingFile['layers'] =>
  layers.filter(({ shapes }) => shapes !== null);

/** The files that a pack can use; a drawing without a used layer gives nothing. */
export const usableOf = (files: readonly NewPackFile[]): UsableFile[] =>
  files.filter(
    (file): file is UsableFile =>
      file.kind !== 'unusable' && (file.kind !== 'drawing' || usedLayersOf(file).length > 0),
  );

/** The heights that `file` gives, as a file of its own when they are layers of a drawing. */
function heightsFrom(file: NewPackFile): HeightsFile[] {
  if (file.kind === 'heights') return [file];
  if (file.kind !== 'drawing' || file.heights === null) return [];
  const { id, name, source, heights } = file;
  return [{ kind: 'heights', id, name, source, ...heights, mayBe: [] }];
}

/** The files with heights, the finest first. */
export const heightsOf = (files: readonly NewPackFile[]): HeightsFile[] =>
  files.flatMap(heightsFrom).sort((a, b) => a.cellMm - b.cellMm);

/** The system with the typed EPSG number; `null` when it is no such number. */
export function systemOf(typed: string): string | null {
  const number = typed.trim();
  return /^\d{4,6}$/.test(number) ? `EPSG:${number}` : null;
}

/** The files that only the planner can say something about: nothing is made while there is one. */
export const askingOf = (files: readonly NewPackFile[]): NewPackFile[] =>
  files.filter(
    (file) => file.kind === 'unusable' && (file.reason === 'no-system' || file.mayBe.length > 0),
  );

/** What the planner said that files with heights show, by the number of the file. */
export type SaidRoles = Readonly<Partial<Record<number, HeightsRole>>>;

/** How surveys name heights with trees and buildings on them. */
const SURFACE_NAME = /(?<![a-z])(dsm|dom|surface)(?![a-z])/i;
/** How they name bare ground. Heights of any other name may have the trees on them. */
const GROUND_NAME = /(?<![a-z])(dtm|dgm|ground|terrain)(?![a-z])/i;
/** How they name heights that count from the ground up. */
const CANOPY_NAME = /(?<![a-z])(chm|canopy|ndsm|ndom)(?![a-z])/i;
/** Ground whose cells are larger than this many of the surface says nothing about what stands on it. */
const MOST_COARSER = 4;
/** Cells of a laser survey: ground as fine as this lies under every surface, however fine that is. */
const FINE_MM = 2000;
/** Cells of finished ground up to this many times as large count before points whose ground is marked. */
const SAME_DETAIL = 1.5;

/** Places to each side at which one box is looked for in others. */
const PROBES = 20;
/** The part of them that must be found: points reach a little beyond a raster of them. */
const MOST_COVERED = 0.9;

/** Whether `boxes` together lie under nearly all of `box`, as the sheets of one survey do. */
function areUnder(boxes: readonly Box[], [west, south, east, north]: Box): boolean {
  const steps = Array.from({ length: PROBES }, (_, i) => (i + 0.5) / PROBES);
  const found = steps.flatMap((across) =>
    steps.filter((up) => {
      const [x, y] = [west + across * (east - west), south + up * (north - south)];
      return boxes.some((own) => x >= own[0] && x <= own[2] && y >= own[1] && y <= own[3]);
    }),
  );
  return found.length >= MOST_COVERED * PROBES ** 2;
}

/**
 * What each file with heights shows: what the planner said, or what its name says. A name counts for a surface
 * only while ground of about the same detail lies under it, and for trees only while there is other ground.
 * Heights that a publisher gives for the whole world count as ground, so do laser points, lines and points, and so
 * do surfaces when nothing else would be the ground. Points only say what stands on the ground while a finished
 * one, by its name or as said, lies under all of them: of the same detail when their ground is marked, and of about
 * the same when it is only estimated.
 */
export function rolesOf(
  files: readonly NewPackFile[],
  said: SaidRoles,
): ReadonlyMap<number, HeightsRole> {
  const heights = heightsOf(files);
  const isNamed = ({ id, name, from, verticalErrorMm }: HeightsFile, words: RegExp): boolean =>
    from === 'cells' && said[id] === undefined && verticalErrorMm === null && words.test(name);
  const named = heights.filter((file) => said[file.id] === 'canopy' || isNamed(file, CANOPY_NAME));
  // Trees alone make no pack: without an answer such a file is the ground.
  const trees =
    named.length < heights.length ? named : named.filter(({ id }) => said[id] === 'canopy');
  const land = heights.filter((file) => !trees.includes(file));
  const ground = land.filter((file) => said[file.id] !== 'surface' && !isNamed(file, SURFACE_NAME));
  const hasGround = ({ box, cellMm }: HeightsFile): boolean =>
    ground.some(
      (under) =>
        overlaps(under.box, box) && under.cellMm <= Math.max(FINE_MM, cellMm * MOST_COARSER),
    );
  const isAboveFinished = (file: HeightsFile): boolean => {
    if (file.from !== 'laser' && file.from !== 'laser-unmarked') return false;
    if (said[file.id] !== undefined) return false;
    const coarsest = file.cellMm * (file.from === 'laser' ? SAME_DETAIL : MOST_COARSER);
    const finished = ground.filter(
      ({ id, name, from, cellMm }) =>
        from === 'cells' && (GROUND_NAME.test(name) || said[id] === 'ground') && cellMm <= coarsest,
    );
    return areUnder(
      finished.map(({ box }) => box),
      file.box,
    );
  };
  const surfaces = land.filter(
    (file) =>
      said[file.id] === 'surface' ||
      (isNamed(file, SURFACE_NAME) && hasGround(file)) ||
      isAboveFinished(file),
  );
  const isAll = surfaces.length === land.length;
  return new Map(
    heights.map((file) => [
      file.id,
      trees.includes(file) ? 'canopy' : !isAll && surfaces.includes(file) ? 'surface' : 'ground',
    ]),
  );
}

/** The files without those that only say how high trees stand: where a pack can be. */
export function landOf(files: readonly NewPackFile[], said: SaidRoles): NewPackFile[] {
  const roles = rolesOf(files, said);
  return files.filter(({ id }) => roles.get(id) !== 'canopy');
}

/**
 * How much larger the cells of a file may be than the finest ones and still count as such: the sheets of one
 * product in degrees have wider cells towards the equator.
 */
const ALIKE = 1.25;

/** The files with the finest cells. */
export function finestOf(files: readonly NewPackFile[]): HeightsFile[] {
  const heights = heightsOf(files);
  const finestMm = heights[0]?.cellMm ?? 0;
  return heights.filter(({ cellMm }) => cellMm <= finestMm * ALIKE);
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
function likelyErrorMm(cellMm: number): number {
  if (cellMm <= 2000) return 500;
  return cellMm <= 10_000 ? 2000 : 4000;
}

/** The error that is filled in for the heights of `file`: as stated, as found between its points, or a usual one. */
export const firstErrorMm = ({ verticalErrorMm, foundErrorMm, cellMm }: HeightsFile): number =>
  verticalErrorMm ?? foundErrorMm ?? likelyErrorMm(cellMm);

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
  call: () => ReturnType<NewPack['chooseFiles']>,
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
    const { files, isCut } = get();
    const known = new Set(files.map(({ id }) => id));
    set({
      files: [...files, ...reply.value.files.filter(({ id }) => !known.has(id))],
      // Files that were left out stay so while others of that time are there.
      isCut: (files.length > 0 && isCut) || reply.value.isCut,
    });
  } else if (reply.error.code !== 'user.cancelled') {
    set({ readFailure: readFailureOf(reply.error) });
  }
}

/**
 * Reads the file `id` again with what the planner says of it, and keeps both; otherwise as `readInto`. An
 * answer that comes while the same file is read counts at once, and the file is read once more after that.
 */
export async function answerInto(
  { newPack }: { readonly newPack: NewPack },
  purpose: FilesPurpose,
  [id, change]: readonly [number, Partial<FileAnswer>],
  get: () => FilesState,
  set: (change: Partial<FilesState>) => void,
  round: () => number,
): Promise<void> {
  const { reading, answers } = get();
  if (reading !== null && reading.again !== id) return;
  const before = answers[id] ?? { crs: null, shapes: null, layers: [] };
  const answer: FileAnswer = { ...before, ...change };
  set({ answers: { ...answers, [id]: answer } });
  if (reading !== null) return;
  const mine = round();
  set({ reading: { done: 0, total: 1, again: id }, readFailure: null });
  for (;;) {
    const sent = get().answers[id] ?? answer;
    const reply = await newPack.answer({ purpose, id, ...sent, layers: [...sent.layers] });
    if (mine !== round()) return;
    if (!reply.ok) {
      set({
        reading: null,
        readFailure: readFailureOf(reply.error),
        // The file is still what it was before the answer.
        answers: { ...get().answers, [id]: before },
      });
      return;
    }
    const { file: read } = reply.value;
    set({
      files: get().files.map((file) => {
        if (file.id !== id) return file;
        // What was written about its origin stays.
        const isWritten = file.kind !== 'unusable' && read.kind !== 'unusable';
        return isWritten ? { ...read, source: file.source } : read;
      }),
    });
    if (get().answers[id] === sent) break;
  }
  set({ reading: null });
}
