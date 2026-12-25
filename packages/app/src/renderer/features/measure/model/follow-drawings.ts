/**
 * Keeps the drawings on the map as they are in the session.
 *
 * @remarks
 * Owns: the overlays of the drawings and of the range rings, and when they are written again: after a
 * change of the drawings, of their heights, of the words, of the scale, of the colours of the map or of the
 * moment of a video.
 * Does not own: the features (`../lib/features.ts`), the layers (`../lib/overlay-layers.ts`) or what is
 * under way, which is painted by the readout (`../ui/readout-chip.tsx`).
 * Runs in: Electron renderer. It needs no part of the page but the map.
 */
import type { Geodetic } from '@miltiadis/domain';
import type { i18n as I18n } from 'i18next';
import type { MapSettingsStore } from '@/shared/config/index.ts';
import type { MapAdapter, OverlayData } from '@/shared/map-adapter/index.ts';
import { isSameOnMap, type Moment, type MomentOnMap } from '@/entities/moment/index.ts';
import { drawingAt, ringsAt } from '../lib/at-moment.ts';
import { collection, measureFeatures } from '../lib/features.ts';
import { ringFeatures } from '../lib/ring-features.ts';
import { measureLayers, ringLayers } from '../lib/overlay-layers.ts';
import { FILES, paletteOf, type Palette } from '../lib/paints.ts';
import { distanceOf } from '../lib/compute.ts';
import { drawingPicture } from '../lib/pictures.ts';
import { metresText, riseText, summaryOf, wordingOf, type Wording } from '../lib/readout.ts';
import { isOff } from './in-groups.ts';
import type { MeasureSession } from './measure-session.ts';
import { riseOf, type MeasureState } from './measure-state.ts';
import type { Measurement, Ring } from './measurement.ts';

/** A label above the figures; any of them may be empty. */
const linesOf = (...lines: readonly string[]): string =>
  lines.filter((text) => text !== '').join('\n');

/** What the map says beside a drawing: its label, and its figures if it shows them. */
function textOf(
  words: Wording,
  { rises }: Pick<MeasureState, 'rises'>,
  drawing: Measurement,
): string {
  if (!drawing.hasFigures) return drawing.label;
  const figures = summaryOf(words, drawing)?.main ?? '';
  return linesOf(drawing.label, figures, riseText(words, riseOf(rises, drawing)));
}

/** A change of the zoom by less than this is not seen on a mark. */
const LEAST_ZOOM = 0.05;

const hasMarks = ({ look }: Measurement): boolean =>
  look.line === 'arrows' || look.start !== 'none' || look.end !== 'none';

type Shown = Pick<MeasureState, 'committed' | 'rises' | 'groups' | 'onlyIds'>;

/** The drawings that are on the map. */
const drawn = (state: Shown): readonly Measurement[] =>
  state.committed.filter((each) => !isOff(state, each));

const LINES = 'measure';
const RINGS = 'range-rings';

/** What the overlay of the drawings holds; all of them whole where there is no moment. */
function linesOn(
  words: Wording,
  palette: Palette,
  state: Shown,
  moment: Moment | null,
  metresPerPx: number,
): OverlayData {
  const shown = drawn(state);
  const text = (drawing: Measurement): string => textOf(words, state, drawing);
  if (moment === null) return measureFeatures(shown, text, { metresPerPx, palette });
  const lengthOf = (places: readonly Geodetic[]): string =>
    metresText(words, distanceOf([places], words.system).geodesicM);
  const scene = { metresPerPx, palette, textOf: text, lengthOf };
  return collection(
    shown
      .filter(({ kind }) => kind !== 'rings')
      .flatMap((each, height) => drawingAt(each, moment, scene, height)),
  );
}

function ringsOn(
  words: Wording,
  palette: Palette,
  state: Shown,
  moment: Moment | null,
): OverlayData {
  const shown = drawn(state);
  const text = ({ label, radiusM }: Ring): string => linesOf(label, metresText(words, radiusM));
  if (moment === null) return ringFeatures(shown, text, palette);
  return collection(
    shown
      .filter(({ kind }) => kind === 'rings')
      .flatMap((each) => ringsAt(each, moment, text, palette)),
  );
}

/** The words as they are written now. */
const wordsNow = (settings: MapSettingsStore, i18n: I18n): Wording =>
  wordingOf(i18n.getFixedT(null, 'measure'), i18n.language, settings.store.getState());

/**
 * The overlays of the drawings at a scale of its own, by their ids: at a moment for a frame of a video, or as
 * they are for a picture or a printed map. They have the usual colours, whatever the look (ADR-0084).
 */
export function drawingsAt(
  { store }: Pick<MeasureSession, 'store'>,
  settings: MapSettingsStore,
  i18n: I18n,
  moment: Moment | null,
  metresPerPx: number,
): ReadonlyMap<string, OverlayData> {
  const words = wordsNow(settings, i18n);
  const state = store.getState();
  return new Map([
    [LINES, linesOn(words, FILES, state, moment, metresPerPx)],
    [RINGS, ringsOn(words, FILES, state, moment)],
  ]);
}

/**
 * Puts the drawings of `session` on `map` until the returned function is called: as they are, or as they are
 * at the moment that `at` says.
 */
export function followDrawings(
  map: MapAdapter,
  { store }: Pick<MeasureSession, 'store'>,
  settings: MapSettingsStore,
  i18n: I18n,
  at: MomentOnMap,
): () => void {
  const lines = map.createGeoJsonOverlay(LINES, 'measure', measureLayers, drawingPicture);
  const rings = map.createGeoJsonOverlay(RINGS, 'range-rings', ringLayers);
  let words = wordsNow(settings, i18n);
  let { metresPerPixel: metresPerPx } = map.camera.view();

  const palette = (): Palette => paletteOf(map.palette());
  const writeLines = (): void => {
    lines.setData(linesOn(words, palette(), store.getState(), at.getState().moment, metresPerPx));
  };
  const writeRings = (): void => {
    rings.setData(ringsOn(words, palette(), store.getState(), at.getState().moment));
  };
  const writeAll = (): void => {
    words = wordsNow(settings, i18n);
    writeLines();
    writeRings();
  };
  writeAll();
  i18n.on('languageChanged', writeAll);
  const stops = [
    settings.store.subscribe(writeAll),
    at.subscribe(({ moment }, before) => {
      if (isSameOnMap(moment, before.moment)) return;
      writeLines();
      writeRings();
    }),
    map.onLook(writeAll),
    // An arrow head keeps its size on the screen, so it is another shape on the ground at another scale.
    map.onMoveEnd(({ metresPerPixel }) => {
      if (Math.abs(Math.log2(metresPerPixel / metresPerPx)) < LEAST_ZOOM) return;
      metresPerPx = metresPerPixel;
      if (store.getState().committed.some(hasMarks)) writeLines();
    }),
    store.subscribe(({ committed, groups, onlyIds, rises }, before) => {
      const isSame =
        committed === before.committed && groups === before.groups && onlyIds === before.onlyIds;
      if (isSame && rises === before.rises) return;
      writeLines();
      if (!isSame) writeRings();
    }),
    () => {
      i18n.off('languageChanged', writeAll);
    },
  ];
  return () => {
    for (const stop of stops) stop();
    lines.remove();
    rings.remove();
  };
}
