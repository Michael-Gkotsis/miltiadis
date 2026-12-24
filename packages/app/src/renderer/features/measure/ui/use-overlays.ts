import { useEffect } from 'react';
import { measureFeatures, ringFeatures } from '../lib/features.ts';
import { metresText, readoutOf, type Wording } from '../lib/readout.ts';
import type { MeasureSession } from '../model/measure-session.ts';
import type { Measurement } from '../model/measurement.ts';

/**
 * Puts the finished measurements on the map, again when they, their words or the one whose readout
 * is open change.
 */
export function useOverlays(session: MeasureSession, words: Wording): void {
  const { t, locale, reference, system, decimalYear } = words;
  useEffect(() => {
    const written: Wording = { t, locale, reference, system, decimalYear };
    let { committed: shown, shownId: openId } = session.store.getState();
    const writeLines = (): void => {
      const textOf = ({ kind, points }: Measurement): string =>
        readoutOf(written, kind, points)?.main ?? '';
      session.lines.setData(measureFeatures(shown, textOf, openId));
    };
    const writeRings = (): void => {
      session.rings.setData(ringFeatures(shown, (radiusM) => metresText(written, radiusM)));
    };
    writeLines();
    writeRings();
    return session.store.subscribe(({ committed, shownId }) => {
      if (committed === shown && shownId === openId) return;
      const isListChanged = committed !== shown;
      shown = committed;
      openId = shownId;
      writeLines();
      if (isListChanged) writeRings();
    });
  }, [session, t, locale, reference, system, decimalYear]);
}
