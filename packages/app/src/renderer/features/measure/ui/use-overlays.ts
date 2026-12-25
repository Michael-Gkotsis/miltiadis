import { useEffect } from 'react';
import { measureFeatures, ringFeatures } from '../lib/features.ts';
import { metresText, riseText, summaryOf, type Wording } from '../lib/readout.ts';
import { riseOf, type MeasureSession } from '../model/measure-session.ts';
import type { Measurement } from '../model/measurement.ts';

/** A label above the figures; any of them may be empty. */
const linesOf = (...lines: readonly string[]): string =>
  lines.filter((text) => text !== '').join('\n');

const isDrawn = ({ isHidden }: Measurement): boolean => isHidden !== true;

/** Puts the finished measurements on the map, again when they or their words change. */
export function useOverlays(session: MeasureSession, words: Wording): void {
  const { t, locale, reference, system, decimalYear } = words;
  useEffect(() => {
    const written: Wording = { t, locale, reference, system, decimalYear };
    let { committed: shown, rises: shownRises } = session.store.getState();
    const writeLines = (): void => {
      const textOf = (measurement: Measurement): string =>
        linesOf(
          measurement.label,
          summaryOf(written, measurement)?.main ?? '',
          riseText(written, riseOf(shownRises, measurement)),
        );
      session.lines.setData(measureFeatures(shown.filter(isDrawn), textOf));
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
    return session.store.subscribe(({ committed, rises }) => {
      if (committed === shown && rises === shownRises) return;
      const isOther = committed !== shown;
      [shown, shownRises] = [committed, rises];
      writeLines();
      if (isOther) writeRings();
    });
  }, [session, t, locale, reference, system, decimalYear]);
}
