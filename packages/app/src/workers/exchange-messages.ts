/**
 * The messages of the exchange worker (`docs/plans/map-finish.md` section 3).
 *
 * @remarks
 * Owns: `ExchangeRequest` and `ExchangeReply`.
 * Does not own: the envelope (`protocol.ts`) or the formats (`@miltiadis/domain/exchange`).
 * Runs in: types only; the window and the worker import them.
 */
import type { Result } from '@miltiadis/domain';
import type { ExchangeFault, MapFeatures, MapFeaturesToWrite } from '@miltiadis/domain/exchange';

/** The formats that are written. */
export type ExchangeFormat = 'geojson' | 'kml' | 'gpx';

/** What the window asks for. */
export type ExchangeRequest =
  | { readonly kind: 'read'; readonly bytes: Uint8Array }
  | {
      readonly kind: 'write';
      readonly format: ExchangeFormat;
      readonly content: MapFeaturesToWrite;
    };

/** What the worker answers, of the kind that was asked for. */
export type ExchangeReply =
  | { readonly kind: 'read'; readonly result: Result<MapFeatures, ExchangeFault> }
  | { readonly kind: 'written'; readonly bytes: Uint8Array };
