/**
 * The view that the map region says it shows (the `map-canvas` slice writes it on the region).
 *
 * @remarks
 * Owns: reading the three attributes.
 * Does not own: writing them.
 * Runs in: Node 24 (Playwright's runner).
 */
import type { Locator } from '@playwright/test';

/** The centre in degrees times ten million and the zoom level times one thousand. */
export interface View {
  readonly lonE7: number;
  readonly latE7: number;
  readonly zoomMilli: number;
}

/** The view of the map region `map`, as of the last movement that ended. */
export function view(map: Locator): Promise<View> {
  return map.evaluate((region: HTMLElement) => ({
    lonE7: Number(region.dataset['lonE7']),
    latE7: Number(region.dataset['latE7']),
    zoomMilli: Number(region.dataset['zoomMilli']),
  }));
}
