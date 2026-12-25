import { ok } from '@miltiadis/domain';
import type { MapFeature } from '@miltiadis/domain/exchange';
import { expect, test } from 'vitest';
import { createProjectDocument } from '@/entities/map-project/index.ts';
import { createDrawings } from './drawings.ts';
import { createDrawingExchange, type ExchangeDeps } from './exchange.ts';

test(
  'what was there is kept as a version before drawings are brought in, which are one step of the undo',
  { tags: ['format'] },
  async () => {
    const document = createProjectDocument();
    const drawings = createDrawings(document);
    const count = (): number => drawings.store.getState().committed.length;
    const place = { latE8: 3_800_000_000, lonE8: 2_400_000_000 };
    const point: MapFeature = {
      shape: 'point',
      points: [place],
      name: 'Spring',
      note: '',
      stroke: null,
      fill: null,
      own: null,
    };
    const atVersion: number[] = [];
    // SAFETY: only what bringing in asks for is there.
    const deps = {
      drawingsOf: () => drawings,
      keepVersion: () => Promise.resolve(atVersion.push(count())),
      files: {
        openFile: () =>
          Promise.resolve(ok({ outcome: 'opened', name: 'a.kml', bytes: new Uint8Array() })),
      },
      worker: {
        read: () => Promise.resolve(ok({ features: [point, point], leftOut: {}, hasHoles: false })),
      },
    } as unknown as ExchangeDeps;
    const exchange = createDrawingExchange(deps);
    await exchange.open();
    await exchange.accept(new Set([1, 2]));
    expect([atVersion, count(), exchange.store.getState().isBusy]).toEqual([[0], 2, false]);
    document.undo();
    expect(count()).toBe(0);
  },
);
