/**
 * Keeps the drawings on the map as they are in the session.
 *
 * @remarks
 * Owns: the overlays of the drawings and of the range rings, and when they are written again: after a
 * change of the drawings, of their heights, of the words or of the scale.
 * Does not own: the features (`drawn-data.ts`), the layers (`../lib/overlay-layers.ts`) or what is
 * under way, which is painted by the readout (`../ui/readout-chip.tsx`).
 * Runs in: Electron renderer. It needs no part of the page but the map.
 */
import type { i18n as I18n } from 'i18next';
import type { MapSettingsStore } from '@/shared/config/index.ts';
import type { MapAdapter } from '@/shared/map-adapter/index.ts';
import { MEASURE_LAYERS, RING_LAYERS } from '../lib/overlay-layers.ts';
import { drawingPicture } from '../lib/pictures.ts';
import { wordingOf, type Wording } from '../lib/readout.ts';
import { LINES_OVERLAY, linesData, RINGS_OVERLAY, ringsData } from './drawn-data.ts';
import type { MeasureSession } from './measure-session.ts';
import type { Measurement } from './measurement.ts';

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
  const lines = map.createGeoJsonOverlay(LINES_OVERLAY, 'measure', MEASURE_LAYERS, drawingPicture);
  const rings = map.createGeoJsonOverlay(RINGS_OVERLAY, 'range-rings', RING_LAYERS);
  const wording = (): Wording =>
    wordingOf(i18n.getFixedT(null, 'measure'), i18n.language, settings.store.getState());
  let words = wording();
  let { metresPerPixel: metresPerPx } = map.camera.view();

  const writeLines = (): void => {
    lines.setData(linesData(store.getState(), words, metresPerPx));
  };
  const writeRings = (): void => {
    rings.setData(ringsData(store.getState(), words));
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
    // An arrow head keeps its size on the screen, so it is another shape on the ground at another scale.
    map.onMoveEnd(({ metresPerPixel }) => {
      if (Math.abs(Math.log2(metresPerPixel / metresPerPx)) < LEAST_ZOOM) return;
      metresPerPx = metresPerPixel;
      if (store.getState().committed.some(hasMarks)) writeLines();
    }),
    store.subscribe(({ committed, rises }, before) => {
      if (committed === before.committed && rises === before.rises) return;
      writeLines();
      if (committed !== before.committed) writeRings();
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
