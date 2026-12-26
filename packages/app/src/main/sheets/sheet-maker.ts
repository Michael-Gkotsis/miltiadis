/**
 * Makes map sheets in main: the file of the person, its view, and the finished sheet beside a pack (M15-T04).
 *
 * @remarks
 * Owns: the one file that is worked on, its temporary folders and their removal, the order of the steps, the
 * record of a finished sheet and why a step gave nothing.
 * Does not own: what a file is and the placing (`@miltiadis/packs`, in the builder process), drawing a PDF
 * (`pdf-reader.ts`), where sheets lie (`sheets.ts`) or the channels (`../ipc/handlers/sheets.ts`).
 * Runs in: Electron main.
 *
 * SECURITY: paths stay in main. What a program said reaches the window without them. Only the tiles of the
 * view lie in a folder that is served; the pictures and the copies do not.
 *
 * INVARIANT: a sheet appears beside a pack only when all of it is on the disk: it is built below a temporary
 * folder there and renamed. A failure, a stop and a quit remove that folder.
 */
import { randomUUID } from 'node:crypto';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { err, ok, parseMapSheet, type MapSheet, type Result } from '@miltiadis/domain';
import type { GatheredSheet, NearPack, SheetFormat, SheetPicture } from '@miltiadis/packs';
import type { RequestOf } from '../../ipc-contract/define-channel.ts';
import type {
  ChosenSheet,
  PreparedSheet,
  RefusedSheet,
  SheetDrawing,
  SheetFault,
  SheetPage,
  sheetsBuild,
} from '../../ipc-contract/sheets.ts';
import {
  createBuilderCall,
  FULL_BYTES,
  systemFreeBytes,
  withoutPaths,
  type BuilderCallDeps,
  type MakerFault,
} from '../pack-builder/builder-call.ts';
import type { BuilderReply, SheetOrigin } from '../pack-builder/builder-messages.ts';
import { readSheetFile } from '../pack-builder/sheet-file.ts';
import type { ShelfPlace } from '../packs/beside-pack.ts';
import type { PdfFault, PdfReader } from './pdf-reader.ts';
import { SHEET_FILES } from './sheets.ts';

/** What the maker needs. */
export interface SheetMakerDeps extends BuilderCallDeps {
  readonly pdf: PdfReader;
  /** The folder for what is read and drawn; it is emptied. */
  readonly filesFolder: string;
  /** The served folder of the views, which stays; what is in it is removed. */
  readonly viewsFolder: string;
  /** Hears of a step that gave nothing: a reason without a path. */
  readonly report: (reason: SheetFault) => void;
  /** The free bytes of the disk of a folder; the system's answer when left out. */
  readonly freeBytes?: (folder: string) => Promise<number>;
}

/** Where a finished sheet goes. */
export interface SheetTarget {
  readonly packId: string;
  /** Whether the pack lies south of the equator. */
  readonly isSouth: boolean;
  /** Asked once the sheet is about to be built; null when the pack can take no more. */
  readonly makePlace: () => Promise<ShelfPlace | null>;
  /** Puts the finished folder in the place of the sheet that is placed anew. */
  readonly replace: ((folder: string) => Promise<void>) | null;
}

type SheetRequest = Omit<RequestOf<typeof sheetsBuild>, 'mountId'>;
type Answer<T> = Promise<Result<T | RefusedSheet, MakerFault>>;
interface BuiltAnswer {
  readonly outcome: 'built';
  readonly sheetId: string;
}

/** What the handlers and the end of the application call. */
export interface SheetMaker {
  /** Takes the file at `path`, which the window calls `name`, in place of the one before. */
  readonly choose: (path: string, name?: string) => Answer<ChosenSheet>;
  readonly look: (page: number, layersOff: readonly string[] | null) => Answer<SheetPage>;
  /** Draws or reads the sheet and cuts it into the tiles that the window shows. */
  readonly makeView: (drawing: SheetDrawing | null, near: NearPack) => Answer<PreparedSheet>;
  readonly build: (request: SheetRequest, target: SheetTarget) => Answer<BuiltAnswer>;
  /** Stops what is under way; with `forget` the file is forgotten too. Resolves when it is over. */
  readonly cancel: (forget: boolean) => Promise<void>;
}

/** The file that is worked on. */
interface Chosen {
  readonly path: string;
  readonly name: string;
  readonly format: SheetFormat;
  readonly bytes: number;
  /** Set when many files are the sheet, which the builder puts into one. */
  readonly many: 'archive' | 'folder' | null;
  prepared: {
    readonly picture: SheetPicture;
    readonly drawing: SheetDrawing | null;
    readonly gathered: GatheredSheet | null;
  } | null;
}

/** A larger file is not copied beside the pack: it can be chosen again when it has to be placed anew. */
const MOST_KEPT_BYTES = 512 * 1024 * 1024;
/** Formats whose files have lost detail already, so that tiles without loss would only be large. */
const PHOTOGRAPHS: ReadonlySet<SheetFormat> = new Set(['jpeg', 'webp', 'tiles']);

/** Sets of files, with the format of the one file that they become. */
const SETS = {
  pmtiles: { format: 'tiles', many: 'archive' },
  'tile-folder': { format: 'tiles', many: 'folder' },
  pieces: { format: 'tiff', many: 'folder' },
} as const;

/** The parts of a sheet that the builder names as wrong. */
const WRONG_PARTS: Readonly<Record<string, SheetFault>> = {
  file: 'damaged',
  size: 'too-large',
  placed: 'no-place',
  pieces: 'pieces',
};
const MISSING_TOOLS = ['pack.gdal-missing', 'pack.gdal-too-old'];

/** Makes the maker, which works on one sheet at a time. */
export function createSheetMaker(deps: SheetMakerDeps): SheetMaker {
  const { pdf, filesFolder, viewsFolder } = deps;
  const freeBytes = deps.freeBytes ?? systemFreeBytes;
  const send = createBuilderCall(deps);
  let chosen: Chosen | null = null;
  let stop = new AbortController();
  /** What is under way: the next step waits for it, so that no two write into one folder. */
  let last: Promise<unknown> = Promise.resolve();

  /** Runs `work` after what is under way, unless it is stopped before its turn. */
  const inTurn = <T>(work: (signal: AbortSignal) => Answer<T>): Answer<T> => {
    const { signal } = stop;
    const turn = last.then(() => (signal.aborted ? err('cancelled' as const) : work(signal)));
    last = turn.catch(() => undefined);
    return turn;
  };

  const refused = (reason: SheetFault, details = ''): Result<RefusedSheet, never> => {
    deps.report(reason);
    return ok({ outcome: 'refused', reason, details });
  };

  const ofPdf = (fault: PdfFault): Result<RefusedSheet, MakerFault> =>
    fault === 'cancelled' ? err('cancelled') : refused(fault);

  /** Why the builder refused; `folder` is on the disk that it writes to. */
  async function refusal(
    reply: BuilderReply,
    folder: string,
  ): Promise<Result<RefusedSheet, MakerFault>> {
    if (reply.kind !== 'refused') return refused('failed', reply.kind);
    const { code, message } = reply;
    if (code === 'sheet.unusable') return refused(WRONG_PARTS[message] ?? 'failed', message);
    if (MISSING_TOOLS.includes(code)) return refused('tools-missing');
    const known = [folder, filesFolder, ...(chosen === null ? [] : [dirname(chosen.path)])];
    const isFull = (await freeBytes(folder)) < FULL_BYTES;
    return refused(isFull ? 'no-space' : 'failed', `${code}\n${withoutPaths(message, known)}`);
  }

  const empty = async (folder: string): Promise<void> => {
    await rm(folder, { recursive: true, force: true, maxRetries: 5 });
    await mkdir(folder, { recursive: true });
  };

  const clean = async (): Promise<void> => {
    await empty(filesFolder);
    await empty(viewsFolder);
  };

  /** The record of a sheet as it was built. */
  const recordOf = (
    { name: fileName, format, prepared }: Chosen,
    request: SheetRequest,
    { sheetId, packId }: Pick<MapSheet, 'sheetId' | 'packId'>,
    { built, tiles, source }: Extract<BuilderReply, { kind: 'sheet-build' }>,
    isKept: boolean,
  ): MapSheet => {
    const { name, source: origin, marking, placed, margin, isWhiteClear } = request;
    const [widthPx, heightPx] = prepared?.picture.size ?? [0, 0];
    const { page = null, dpi = null, layersOff = [] } = prepared?.drawing ?? {};
    return {
      kind: 'map-sheet',
      schemaVersion: 1,
      sheetId,
      packId,
      name,
      source: origin,
      marking,
      placed,
      margin,
      isWhiteClear,
      file: {
        format,
        name: fileName,
        ...source,
        page,
        dpi,
        layersOff: [...layersOff],
        widthPx,
        heightPx,
        isKept,
      },
      picture: { ...tiles, ...built },
    };
  };

  return {
    choose: (path, givenName) =>
      inTurn<ChosenSheet>(async () => {
        chosen = null;
        pdf.close();
        await clean();
        const read = await readSheetFile(path);
        if (read === null) return refused('gone');
        const { kind, bytes } = read;
        const name = (givenName ?? read.name).slice(0, 255);
        if (kind === 'unknown') return refused('unknown');
        if (kind === 'too-many') return refused('too-large');
        if (kind === 'coreldraw' || kind === 'opendocument') {
          return ok({ outcome: 'save-first', program: kind, name });
        }
        const isSet = kind === 'pmtiles' || kind === 'tile-folder' || kind === 'pieces';
        const { format, many } = isSet ? SETS[kind] : { format: kind, many: null };
        const next: Chosen = { path, name, format, bytes, many, prepared: null };
        const file = { name, format, bytes };
        if (format !== 'pdf') {
          chosen = next;
          return ok({ outcome: 'picture', file });
        }
        const opened = await pdf.open(path);
        if (!opened.ok) return ofPdf(opened.error);
        chosen = next;
        return ok({ outcome: 'pdf', file, pages: opened.value.pages });
      }),

    look: (page, layersOff) =>
      inTurn<SheetPage>(async () => {
        if (chosen?.format !== 'pdf') return refused('gone');
        const looked = await pdf.look(page, layersOff);
        return looked.ok ? ok({ outcome: 'page', ...looked.value }) : ofPdf(looked.error);
      }),

    makeView: (drawing, near) =>
      inTurn<PreparedSheet>(async (signal) => {
        const sheet = chosen;
        if (sheet === null) return refused('gone');
        sheet.prepared = null;
        await clean();
        let from: SheetOrigin;
        let isReduced = false;
        if (sheet.format === 'pdf') {
          if (drawing === null) return refused('failed', 'no page');
          const folder = join(filesFolder, 'page');
          await mkdir(folder);
          const drawn = await pdf.draw(drawing, folder);
          if (!drawn.ok) return ofPdf(drawn.error);
          const { size, parts } = drawn.value;
          ({ isReduced } = drawn.value);
          from = { drawn: { size, parts, hasAlpha: false, own: null } };
        } else {
          const { path, format, many } = sheet;
          from = many === null ? { path, format } : { path, many, near };
        }
        const view = randomUUID().slice(0, 8);
        const reply = await send(
          {
            kind: 'sheet-view',
            from,
            workDir: join(filesFolder, 'read'),
            viewDir: join(viewsFolder, view),
          },
          signal,
        );
        if (!reply.ok) return reply;
        if (reply.value.kind !== 'sheet-view') return refusal(reply.value, filesFolder);
        const { picture, lastZoom, gathered } = reply.value;
        sheet.prepared = { picture, drawing: sheet.format === 'pdf' ? drawing : null, gathered };
        const { own } = picture;
        const [widthPx, heightPx] = picture.size;
        const facts = { outcome: 'ready' as const, widthPx, heightPx, view, lastZoom, isReduced };
        if (own === null) return ok({ ...facts, own });
        if (own.by === 'file') {
          const corners = own.corners.map(([lon, lat]): [number, number] => [lon, lat]);
          return ok({ ...facts, own: { by: own.by, crs: own.crs, corners } });
        }
        const corners = own.corners.map(({ sheet: at, ground }) => ({
          sheet: [...at] as [number, number],
          ground: [...ground] as [number, number],
        }));
        return ok({ ...facts, own: { by: own.by, corners } });
      }),

    build: (request, { packId, isSouth, makePlace, replace }) =>
      inTurn<BuiltAnswer>(async (signal) => {
        const sheet = chosen;
        if (sheet?.prepared == null) return refused('gone');
        const place = await makePlace();
        if (place === null) return refused('too-many');
        const { temporary } = place;
        const folder = join(temporary, 'sheet');
        try {
          await mkdir(folder);
          const { placed, margin, isWhiteClear } = request;
          const { picture, gathered } = sheet.prepared;
          const { path: sourcePath, bytes } = gathered ?? sheet;
          const isKept = sheet.format !== 'tiles' && bytes <= MOST_KEPT_BYTES;
          const isLossless = !PHOTOGRAPHS.has(sheet.format);
          const reply = await send(
            {
              kind: 'sheet-build',
              workDir: join(temporary, 'work'),
              picture,
              wishes: { placed, margin, isWhiteClear, isSouth, isLossless },
              tilesPath: join(folder, SHEET_FILES.tiles),
              sourcePath,
              copyPath: isKept ? join(folder, SHEET_FILES.source) : null,
              source: gathered?.source ?? null,
            },
            signal,
          );
          if (!reply.ok) return reply;
          if (reply.value.kind !== 'sheet-build') return await refusal(reply.value, temporary);
          const sheetId = request.replaces ?? place.id;
          const record = recordOf(sheet, request, { sheetId, packId }, reply.value, isKept);
          const text = JSON.stringify(record);
          // What this version would not read again is not left beside a pack.
          const read = parseMapSheet(new TextEncoder().encode(text));
          if (!read.ok) return refused('failed', read.error.field ?? read.error.code);
          await writeFile(join(folder, SHEET_FILES.record), text);
          await (replace ?? place.keep)(folder);
          return ok({ outcome: 'built', sheetId });
        } finally {
          await rm(temporary, { recursive: true, force: true, maxRetries: 5 });
        }
      }),

    async cancel(forget) {
      stop.abort();
      stop = new AbortController();
      pdf.stop();
      await last;
      if (!forget) return;
      chosen = null;
      pdf.close();
      await clean();
    },
  };
}
