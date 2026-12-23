import { useEffect } from 'react';
import { measureFeatures, ringFeatures } from '../lib/features.ts';
import { metresText, readoutOf, type Wording } from '../lib/readout.ts';
import type { MeasureSession } from '../model/measure-session.ts';

/** Puts the finished measurements on the map, again when they or their words change. */
export function useOverlays(session: MeasureSession, words: Wording): void {
  const { t, locale, reference, system, decimalYear } = words;
  useEffect(() => {
    const written: Wording = { t, locale, reference, system, decimalYear };
    let shown = session.store.getState().committed;
    const write = (): void => {
      session.lines.setData(
        measureFeatures(shown, ({ kind, points }) => readoutOf(written, kind, points)?.main ?? ''),
      );
      session.rings.setData(ringFeatures(shown, (radiusM) => metresText(written, radiusM)));
    };
    write();
    return session.store.subscribe(({ committed }) => {
      if (committed === shown) return;
      shown = committed;
      write();
    });
  }, [session, t, locale, reference, system, decimalYear]);
}
