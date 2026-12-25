import { expect, test } from 'vitest';
import { keepSpareGround, SPARES } from './spare-ground.ts';

type GroundMap = Parameters<typeof keepSpareGround>[0];

test(
  'some textures of the ground are ready at rest, and none once the ground is flat',
  { tags: ['hot:view'] },
  () => {
    const pool: { size: number }[] = [];
    let [made, freed] = [0, 0];
    const clearRTTPool = (): void => {
      freed += pool.length;
      pool.length = 0;
    };
    const painter = {
      _rttObjectRecyclePool: pool,
      clearRTTPool,
      destroyRTTResources: clearRTTPool,
      acquireRTT: (size: number) => {
        made += 1;
        return { size };
      },
    };
    const terrain = { tileManager: { tileSize: 1024 }, qualityFactor: 2 };
    let isRaised = true;
    const getTerrain = (): object | null => (isRaised ? {} : null);
    const map = { painter, terrain, getTerrain } as unknown as GroundMap;
    keepSpareGround(map);
    keepSpareGround(map);
    map.painter.clearRTTPool();
    map.painter.clearRTTPool();
    expect.soft(pool).toEqual(Array.from({ length: SPARES }, () => ({ size: 2048 })));
    expect.soft([made, freed]).toEqual([SPARES, 0]);
    pool.push({ size: 2048 });
    map.painter.clearRTTPool();
    expect.soft([made, freed, pool.length]).toEqual([SPARES, 1, SPARES]);
    isRaised = false;
    map.painter.destroyRTTResources();
    expect.soft([made, freed, pool.length]).toEqual([SPARES, SPARES + 1, 0]);
  },
);
