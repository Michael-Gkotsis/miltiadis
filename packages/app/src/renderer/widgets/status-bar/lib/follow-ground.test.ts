import { geodeticFromGridMm, packFrameOf, type Geodetic } from '@miltiadis/domain';
import { aPackManifest } from '@miltiadis/domain/testing';
import { expect, test } from 'vitest';
import type { TerrainClient } from '@/shared/worker-client/index.ts';
import { bandDegrees, followGround, type Ground } from './follow-ground.ts';

type Asked = Pick<TerrainClient, 'store' | 'heightsAt' | 'slopeTiles'>;

test(
  'the readout asks for one place at a time and then only for the newest, keeps the slope tile, and shows nothing where nothing is known',
  { tags: ['hot:geo'] },
  async () => {
    const manifest = aPackManifest();
    const frame = packFrameOf(manifest);
    const asked: number[] = [];
    let tiles = 0;
    const bands = new Uint8Array(512 * 512).fill(3);
    const terrain = {
      store: { getState: () => ({ status: 'ready', manifest, frame }) },
      heightsAt: (points: readonly { readonly xMm: number }[]) => {
        const xMm = points[0]?.xMm ?? 0;
        asked.push(xMm);
        const isKnown = xMm >= 0;
        const value = { level: 0, cellMm: 1000, groundMm: [isKnown ? 287_400 : null] };
        return Promise.resolve({ ok: true, value });
      },
      slopeTiles: () => {
        tiles += 1;
        return Promise.resolve({ ok: true, value: [bands] });
      },
    } as unknown as Asked;
    const shown: Ground[] = [];
    const follow = followGround(terrain, (ground) => shown.push(ground));
    const settled = (): Promise<void> => new Promise((resolve) => setTimeout(resolve));

    const placeAt = (xMm: number): Geodetic => {
      const out = new Float64Array(2);
      geodeticFromGridMm(frame, xMm, 500_000, out);
      return { latDeg: out[0] ?? 0, lonDeg: out[1] ?? 0 };
    };
    for (const xMm of [10_000, 20_000, 30_000]) follow(placeAt(xMm));
    await settled();
    expect(asked.map((xMm) => Math.round(xMm / 1000))).toEqual([10, 30]);
    expect(shown).toEqual(Array(2).fill({ heightMm: 287_400, band: 3 }));
    expect(tiles).toBe(1);

    follow(placeAt(-50_000));
    await settled();
    expect(shown.at(-1)).toEqual({ heightMm: null, band: null });

    expect([0, 3, 15].map(bandDegrees)).toEqual([
      { from: undefined, to: 2 },
      { from: 6, to: 8 },
      { from: 60, to: undefined },
    ]);
  },
);
