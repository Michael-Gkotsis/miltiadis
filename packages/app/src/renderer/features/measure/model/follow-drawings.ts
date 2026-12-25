/**
 * Keeps the drawings on the map as they are in the session.
 *
 * @remarks
 * Owns: the overlays of the drawings and of the range rings, and when they are written again: after a
 * change of the drawings, of their heights, of the words, of the scale or of the colours of the map.
 * Does not own: the features (`../lib/features.ts`), the layers (`../lib/overlay-layers.ts`) or what is
 * under way, which is painted by the readout (`../ui/readout-chip.tsx`).
 * Runs in: Electron renderer. It needs no part of the page but the map.
 */
import type { i18n as I18n } from 'i18next';
import type { MapSettingsStore } from '@/shared/config/index.ts';
import type { MapAdapter } from '@/shared/map-adapter/index.ts';
import { measureFeatures, ringFeatures } from '../lib/features.ts';
import { measureLayers, ringLayers } from '../lib/overlay-layers.ts';
import { paletteOf } from '../lib/paints.ts';
import { drawingPicture } from '../lib/pictures.ts';
import { metresText, riseText, summaryOf, wordingOf, type Wording } from '../lib/readout.ts';
import { isOff } from './in-groups.ts';
import type { MeasureSession } from './measure-session.ts';
import { riseOf, type MeasureState } from './measure-state.ts';
import type { Measurement } from './measurement.ts';

/** A label above the figures; any of them may be empty. */
const linesOf = (...lines: readonly string[]): string =>
  lines.filter((text) => text !== '').join('\n');

/** What the map says beside a drawing: its label, and its figures if it shows them. */
function textOf(words: Wording, { rises }: MeasureState, drawing: Measurement): string {
  if (!drawing.hasFigures) return drawing.label;
  const figures = summaryOf(words, drawing)?.main ?? '';
  return linesOf(drawing.label, figures, riseText(words, riseOf(rises, drawing)));
}

/** A change of the zoom by less than this is not seen on a mark. */
const LEAST_ZOOM = 0.05;

const hasMarks = ({ look }: Measurement): boolean =>
  look.line === 'arrows' || look.start !== 'none' || look.end !== 'none';

/** Puts the drawings of `session` on `map` until the returned function is called. */
export function followDrawings(
  map: MapAdapter,
  { store }: Pick<MeasureSession, 'store'>,
  settings: MapSettingsStore,
  i18n: I18n,
): () => void {
  const lines = map.createGeoJsonOverlay('measure', 'measure', measureLayers, drawingPicture);
  const rings = map.createGeoJsonOverlay('range-rings', 'range-rings', ringLayers);
  const wording = (): Wording =>
    wordingOf(i18n.getFixedT(null, 'measure'), i18n.language, settings.store.getState());
  let words = wording();
  let { metresPerPixel: metresPerPx } = map.camera.view();

  const drawn = (): readonly Measurement[] => {
    const state = store.getState();
    return state.committed.filter((each) => !isOff(state, each));
  };
  const writeLines = (): void => {
    const state = store.getState();
    const text = (drawing: Measurement): string => textOf(words, state, drawing);
    const scene = { metresPerPx, palette: paletteOf(map.palette()) };
    lines.setData(measureFeatures(drawn(), text, scene));
  };
  const writeRings = (): void => {
    rings.setData(
      ringFeatures(
        drawn(),
        ({ label, radiusM }) => linesOf(label, metresText(words, radiusM)),
        paletteOf(map.palette()),
      ),
    );
  };
  const writeAll = (): void => {
    words = wording();
    writeLines();
    writeRings();
  };
  writeAll();
  i18n.on('languageChanged', writeAll);
  const stops = [
    settings.store.subscribe(writeAll),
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
