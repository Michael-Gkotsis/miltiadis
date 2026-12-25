/**
 * The exchange worker: reads and writes files of other map programs (`docs/plans/map-finish.md` section 3).
 *
 * @remarks
 * Owns: this worker's dispatch of a request to the reader or the writer.
 * Does not own: the messages (`exchange-messages.ts`) or the formats (`@miltiadis/domain/exchange`).
 * Runs in: Web Worker, started from `app://bundle` for one file and ended after it.
 *
 * SECURITY: a file of another person is read here and never in the window, so one that is built to be slow
 * holds up nothing and is ended with the worker.
 */
import { readMapFile, writeGeoJson, writeGpx, writeKml } from '@miltiadis/domain/exchange';
import type { ExchangeReply, ExchangeRequest } from './exchange-messages.ts';
import { serve } from './serve.ts';

const WRITERS = { geojson: writeGeoJson, kml: writeKml, gpx: writeGpx };

function answer(request: ExchangeRequest): ExchangeReply {
  if (request.kind === 'read') return { kind: 'read', result: readMapFile(request.bytes) };
  return { kind: 'written', bytes: WRITERS[request.format](request.content) };
}

// SAFETY: only the client of `exchange-client.ts` posts here.
serve(self, (request) => Promise.resolve(answer(request as ExchangeRequest)));
