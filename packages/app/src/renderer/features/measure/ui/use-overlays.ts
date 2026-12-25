import { useEffect } from 'react';
import type { MapAdapter } from '@/shared/map-adapter/index.ts';
import { measureFeatures, ringFeatures } from '../lib/features.ts';
import { metresText, riseText, summaryOf, type Wording } from '../lib/readout.ts';
import { riseOf, type MeasureSession } from '../model/measure-session.ts';
import type { Measurement } from '../model/measurement.ts';

/** A label above the figures; any of them may be empty. */
const linesOf = (...lines: readonly string[]): string =>
  lines.filter((text) => text !== '').join('\n');

/** A change of the zoom by less than this is not seen on a mark. */
const LEAST_ZOOM = 0.05;

const hasMarks = ({ look }: Measurement): boolean =>
  look.line === 'arrows' || look.start !== 'none' || look.end !== 'none';
const isDrawn = ({ isHidden }: Measurement): boolean => isHidden !== true;

/** Puts the finished measurements on the map, again when they or their words change. */
export function useOverlays(map: MapAdapter, session: MeasureSession, words: Wording): void {
  const { t, locale, reference, system, decimalYear } = words;
  useEffect(() => {
    const written: Wording = { t, locale, reference, system, decimalYear };
    let { committed: shown, rises: shownRises } = session.store.getState();
    let { metresPerPixel: metresPerPx } = map.camera.view();
    const writeLines = (): void => {
      const textOf = (measurement: Measurement): string =>
        linesOf(
          measurement.label,
          !measurement.hasFigures ? '' : (summaryOf(written, measurement)?.main ?? ''),
          measurement.hasFigures ? riseText(written, riseOf(shownRises, measurement)) : '',
        );
      session.lines.setData(measureFeatures(shown.filter(isDrawn), textOf, metresPerPx));
    };
    const writeRings = (): void => {
      session.rings.setData(
        ringFeatures(shown.filter(isDrawn), ({ label, radiusM }) =>
          linesOf(label, metresText(written, radiusM)),
        ),
      );
    };
    writeLines();
    writeRings();
    // An arrow head keeps its size on the screen, so it is another shape on the ground at another scale.
    const stopMoves = map.onMoveEnd(({ metresPerPixel }) => {
      if (Math.abs(Math.log2(metresPerPixel / metresPerPx)) < LEAST_ZOOM) return;
      metresPerPx = metresPerPixel;
      if (shown.some(hasMarks)) writeLines();
    });
    const stopStore = session.store.subscribe(({ committed, rises }) => {
      if (committed === shown && rises === shownRises) return;
      const isOther = committed !== shown;
      [shown, shownRises] = [committed, rises];
      writeLines();
      if (isOther) writeRings();
    });
    return () => {
      stopMoves();
      stopStore();
    };
  }, [map, session, t, locale, reference, system, decimalYear]);
}
