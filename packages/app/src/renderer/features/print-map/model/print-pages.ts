/**
 * The pages of a printed map with their pictures (`docs/plans/map-print.md` sections 4 and 5).
 *
 * @remarks
 * Owns: what stands on each page, drawing its map pictures one after the other, and fewer dots where the
 * graphics card refuses.
 * Does not own: the look of a page (`../lib/sheet-page.ts`), the map (`shared/map-adapter`), or what is
 * done with a page (`print-session.ts`, `../ui/sheet-preview.tsx`).
 * Runs in: Electron renderer.
 *
 * A picture of A3 has 13 million dots. Each is given up as soon as it is a JPEG, so the memory does not
 * grow with the number of sheets.
 */
import {
  LAYER_GROUP_IDS,
  type LayerGroupId,
  type PrintSettings,
  type ReferenceSystemId,
} from '@miltiadis/domain';
import type { TFunction } from 'i18next';
import { datumName, type OpenPack } from '@/entities/terrain-pack/index.ts';
import type { SvgNode } from '@/shared/lib/index.ts';
import {
  GraphicsLimitError,
  type MapAdapter,
  type OverlayData,
} from '@/shared/map-adapter/index.ts';
import { COLORS } from '@/shared/ui/index.ts';
import { sharedMetres, type PrintPlan } from '../lib/print-plan.ts';
import type { ExplainedColors, PrintedMap } from '../lib/printed-map.ts';
import { picturesIn, withAddresses } from '../lib/lifted-pictures.ts';
import { overviewPage, overviewRect, sheetPage, type PictureShapes } from '../lib/sheet-page.ts';
import { sheetPictures, type SheetPictures } from '../lib/sheet-picture.ts';

/** What is printed, as it is now. */
export interface PrintSource {
  readonly map: MapAdapter;
  readonly pack: OpenPack;
  readonly system: ReferenceSystemId;
  /** The line of `outputMarking`. */
  readonly marking: string | null;
  /** The drawings by their overlay, for ground of `metresPerPx` under a pixel of their sizes. */
  readonly drawings: (metresPerPx: number) => Readonly<Record<string, OverlayData>>;
  /** The notices of the pack and of the heights added to it. */
  readonly credits: string;
  /** The colours of calculations. */
  readonly analysis: readonly ExplainedColors[];
  readonly t: TFunction<'print-map'>;
  readonly locale: string;
}

export interface PrintedPage {
  readonly svg: SvgNode;
  readonly pictures: readonly Blob[];
  /** UNITS: dots to an inch that the map was drawn with. */
  readonly dpi: number;
}

export interface PageOptions {
  /** UNITS: dots to an inch, the most wanted first; the next are for a graphics card that refuses. */
  readonly dpi: readonly number[];
  /** The address by which the page finds each of its pictures. */
  readonly hrefs: (pictures: readonly Blob[]) => readonly string[];
  readonly signal: AbortSignal;
}

/** The grid is drawn as lines of the page, true to the paper. */
const NEVER: readonly LayerGroupId[] = ['mgrs-grid'];
const DRAWN: readonly LayerGroupId[] = ['measure', 'range-rings', 'analysis'];
const JPEG = { type: 'image/jpeg', quality: 0.92 };

interface Drawn {
  readonly placed: SheetPictures['pictures'];
  readonly grounds: readonly Blob[];
  /** Of each picture. */
  readonly shapes: readonly (PictureShapes | null)[];
  readonly contourM: number | null;
}

async function drawAll(
  source: PrintSource,
  settings: PrintSettings,
  { pictures, pixelRatio, grow, metresPerPx }: SheetPictures,
  signal: AbortSignal,
  prefix: string,
): Promise<Drawn> {
  const data = settings.drawings ? source.drawings(metresPerPx) : {};
  const grounds: Blob[] = [];
  const shapes: (PictureShapes | null)[] = [];
  const steps: number[] = [];
  for (const [i, { view, widthPx, heightPx }] of pictures.entries()) {
    const map = source.map.createPictureMap({
      widthPx,
      heightPx,
      pixelRatio,
      grow,
      data,
      isRaised: false,
      withoutGroups: settings.drawings ? NEVER : [...NEVER, ...DRAWN],
      paper: { hasLighterHills: settings.lighterHills },
    });
    try {
      // Shapes stay sharp at any size and are the same in every reader of the PDF.
      const drawn = settings.drawings
        ? await map.drawShapes(view, `${prefix}${String(i)}-`, signal)
        : null;
      const ground = drawn?.ground ?? (await map.draw(view, signal));
      grounds.push(await ground.convertToBlob(JPEG));
      shapes.push(drawn);
      const step = map.contourStepM();
      if (step !== null) steps.push(step);
    } finally {
      map.destroy();
    }
  }
  const contourM = steps.length === 0 ? null : Math.min(...steps);
  return { placed: pictures, grounds, shapes, contourM };
}

/** @throws When the graphics card refuses the fewest dots too, or `signal` stops it. */
async function drawnWith(
  dpi: readonly number[],
  signal: AbortSignal,
  draw: (dpi: number) => Promise<Drawn>,
): Promise<Drawn & { readonly dpi: number }> {
  let failure: unknown = new Error('print: no number of dots');
  for (const dots of dpi) {
    try {
      return { ...(await draw(dots)), dpi: dots };
    } catch (error) {
      signal.throwIfAborted();
      if (!(error instanceof GraphicsLimitError)) throw error;
      failure = error;
    }
  }
  throw failure;
}

function printedMap(
  source: PrintSource,
  settings: PrintSettings,
  { grid, plan, sheets }: PrintPlan,
  contourM: number | null,
): PrintedMap {
  const { manifest } = source.pack;
  const { t, locale, marking, system, map, credits } = source;
  return {
    t,
    locale,
    marking,
    system,
    grid,
    contourM,
    date: new Date(),
    title: settings.title,
    format: plan.format,
    scale: plan.scale,
    count: sheets.length,
    pack: {
      name: manifest.name,
      builtOn: manifest.builtOn,
      heights: datumName(manifest.verticalDatum, source.locale),
      credits,
    },
    analysis: source.analysis.filter(({ isOfLine }) => settings.drawings || !isOfLine),
    groups: new Set(LAYER_GROUP_IDS.filter((group) => map.isGroupVisible(group))),
    colors: COLORS.dark,
    hasSigns: settings.signs,
  };
}

/** How many pages there are: several sheets have an overview before them. */
export const pageCountOf = ({ sheets }: Pick<PrintPlan, 'sheets'>): number =>
  sheets.length === 1 ? 1 : sheets.length + 1;

/** The page of one sheet before its map is drawn; null for several. */
export function blankPage(
  source: PrintSource,
  settings: PrintSettings,
  plan: PrintPlan,
): SvgNode | null {
  const [sheet, more] = plan.sheets;
  if (sheet === undefined || more !== undefined) return null;
  return sheetPage(printedMap(source, settings, plan, null), sheet, []);
}

/**
 * Makes page `number`, counted from 1.
 *
 * @throws When the pictures cannot be drawn, or `signal` stops it.
 */
export async function makePage(
  source: PrintSource,
  settings: PrintSettings,
  plan: PrintPlan,
  number: number,
  { dpi, hrefs, signal }: PageOptions,
): Promise<PrintedPage> {
  const { grid, ground, sheets } = plan;
  const { format, scale } = plan.plan;
  const blank = printedMap(source, settings, plan, null);
  const sheet = sheets[number - 1 - (sheets.length === 1 ? 0 : 1)];
  const rect = sheet === undefined ? overviewRect(blank, ground) : format.map;
  const shown = sheet?.ground ?? ground;
  // UNITS: a micrometre of paper is `ownScale` micrometres of ground.
  const ownScale =
    sheet === undefined ? ((ground.eastMm - ground.westMm) * 1000) / rect.widthUm : scale;
  const prefix = `p${String(number)}-`;
  const {
    placed,
    grounds,
    shapes,
    contourM,
    dpi: used,
  } = await drawnWith(dpi, signal, (dots) =>
    drawAll(
      source,
      settings,
      sheetPictures(grid, shown, rect, {
        scale: ownScale,
        dpi: dots,
        isOverview: sheet === undefined,
      }),
      signal,
      prefix,
    ),
  );
  const marks = picturesIn(shapes.flatMap((each) => each?.nodes ?? []));
  const pictures = [...grounds, ...marks.values()];
  const addresses = hrefs(pictures);
  const markAt = new Map(
    [...marks.keys()].map((old, i) => [old, addresses[grounds.length + i] ?? '']),
  );
  const on = placed.map(({ place, piece }, i) => {
    const own = shapes[i] ?? null;
    return {
      href: addresses[i] ?? '',
      place,
      piece,
      shapes: own && { ...own, nodes: withAddresses(own.nodes, markAt) },
    };
  });
  const map = { ...blank, contourM };
  if (sheet !== undefined) return { svg: sheetPage(map, sheet, on), pictures, dpi: used };
  return {
    svg: overviewPage(map, { ground, sheets, rect, sharedM: sharedMetres(scale) }, on),
    pictures,
    dpi: used,
  };
}
