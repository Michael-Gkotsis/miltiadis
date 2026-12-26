import type { CustomLayerInterface, Map as MapLibreMap } from 'maplibre-gl';
import { expect, test } from 'vitest';
import { createRoofLayer, type RoofDeps } from './roof-layer.ts';
import type { At } from './roof-tiles.ts';

/** A layer on a map whose ground is `ground` now, seen whole; `rest` draws for as long as the map is asked to. */
function layerOn(roofs: RoofDeps['protocol']['roofs']) {
  const now = { ground: [] as readonly At[], drawn: 0, isAsked: false };
  const given: number[][] = [];
  const gl = new Proxy({} as WebGL2RenderingContext, {
    get: (_, name) => {
      if (name === 'uniform3f') return (_at: unknown, ...of: number[]) => given.push(of);
      if (name === 'drawArrays') return () => (now.drawn += 1);
      return /^[A-Z_\d]+$/.test(String(name)) ? 1 : () => ({});
    },
  });
  let layer: CustomLayerInterface | undefined;
  const map = {
    terrain: {
      tileManager: {
        getRenderableTiles: () =>
          now.ground.map(([z, x, y]) => ({ tileID: { canonical: { z, x, y } } })),
        getSourceTile: () => ({ dem: {}, tileID: { canonical: { z: 14 } } }),
      },
      getMinMaxElevation: () => ({ minElevation: 0, maxElevation: 1 }),
    },
    getCenter: () => ({ lat: 0, lng: 0 }),
    getLayer: () => layer,
    addLayer: (added: CustomLayerInterface) => (layer = added),
    triggerRepaint: () => (now.isAsked = true),
  } as unknown as MapLibreMap;
  const roofLayer = createRoofLayer(map, {
    protocol: { roofs, load: () => Promise.resolve({ data: null }) },
    isWanted: () => true,
    photo: () => undefined,
    exaggeration: () => 1,
    look: () => ({ color: '#808080', opacity: 1, light: 1 }),
    before: () => undefined,
    isStyleLoaded: () => true,
  });
  roofLayer.restore();
  const mainMatrix = [1e-9, 0, 0, 0, 0, 1e-9, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1];
  /** Draws once and gives how many tiles are in the picture. */
  const draw = (): number => {
    now.drawn = 0;
    now.isAsked = false;
    layer?.render(gl, { defaultProjectionData: { mainMatrix } } as never);
    return now.drawn;
  };
  const rest = async (): Promise<number> => {
    let drawn = draw();
    for (let i = 0; i < 200; i += 1) {
      await new Promise((resolve) => setTimeout(resolve, 0));
      if (!now.isAsked) return drawn;
      drawn = draw();
    }
    throw new Error('drawn without end');
  };
  return { roofLayer, given, draw, rest, show: (ground: readonly At[]) => (now.ground = ground) };
}

test(
  'a map at rest shows every building, none goes away while finer ones are made, and nothing waits for ever',
  { tags: ['hot:tiles'] },
  async () => {
    const mesh = () => Promise.resolve(new Float32Array(12));
    let make: RoofDeps['protocol']['roofs'] = mesh;
    const { roofLayer, given, draw, rest, show } = layerOn((at, signal) => make(at, signal));
    const row = (z: number, count: number, from = 0) =>
      Array.from({ length: count }, (_, x): At => [z, from + x, 0]);

    // On the finest level a tile of the ground has one of buildings.
    show(row(18, 20));
    expect.soft(await rest()).toBe(20);
    expect.soft(roofLayer.isComplete()).toBe(true);

    // Further out: until the new tiles are there, the sixteen that lie in them stand in.
    show([[14, 0, 0]]);
    expect.soft(draw()).toBe(16);
    expect.soft(roofLayer.isComplete()).toBe(false);
    expect.soft(await rest()).toBe(4);

    // Beside a tile that is there, a coarser one shows no more than its part for one that is not.
    show([[14, 3, 0]]);
    await rest();
    show(row(18, 1, 48));
    await rest();
    show(row(18, 2, 48));
    expect.soft(draw()).toBe(2);
    // The last number of each tile that is given to the shader is the part of it that is drawn.
    expect.soft([given.at(-3), given.at(-1)]).toEqual([
      [0, 0, 1],
      [1 / 8, 0, 1 / 8],
    ]);
    await rest();

    // A tile that fails for no fault of its own is tried again, and no more than three times.
    let tries = 0;
    make = () => Promise.reject(new Error(`try ${String((tries += 1))}`));
    show(row(18, 1, 900));
    expect.soft(await rest()).toBe(0);
    expect.soft([tries, roofLayer.isComplete()]).toEqual([3, true]);

    // Reads that nobody waits for any more end and make room for others.
    make = (_, signal) =>
      new Promise((_resolve, reject) => {
        signal.addEventListener('abort', () => {
          reject(new DOMException('given up', 'AbortError'));
        });
      });
    show(row(18, 3, 1000));
    draw();
    make = mesh;
    show(row(18, 2, 2000));
    expect.soft(await rest()).toBe(2);
  },
);
