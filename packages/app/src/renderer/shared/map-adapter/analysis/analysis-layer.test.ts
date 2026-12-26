import { packFrameOf } from '@miltiadis/domain';
import type {
  CustomLayerInterface,
  CustomRenderMethodInput,
  Map as MapLibreMap,
} from 'maplibre-gl';
import { expect, test } from 'vitest';
import { createAnalysisLayer } from './analysis-layer.ts';
import type { AnalysisRaster } from './analysis-raster.ts';
import type { MapPalette } from '../style/look.ts';

const PALETTE = new Proxy({}, { get: () => '#336699' }) as MapPalette;

/** A context that keeps the textures that live, the rows sent and the draws; the rest does nothing. */
function aContext() {
  const textures = new Set<object>();
  const sent: number[] = [];
  let draws = 0;
  const members: Record<string, unknown> = {
    createTexture: () => {
      const made = {};
      textures.add(made);
      return made;
    },
    deleteTexture: (made: object) => textures.delete(made),
    texSubImage2D: (...args: number[]) => sent.push(args[5] ?? 0),
    drawElements: () => {
      draws += 1;
    },
  };
  const gl = new Proxy(members, {
    get: (found, name: string) =>
      found[name] ??
      (/^[A-Z_0-9]+$/.test(name) ? 1 : name.startsWith('create') ? () => ({}) : () => null),
  }) as unknown as WebGL2RenderingContext;
  return { gl, textures, sent, draws: () => draws };
}

test(
  'a raster stays on the map until the next one of its name is sent, and gives its bytes back once',
  { tags: ['hot:view'] },
  () => {
    let layer: CustomLayerInterface | undefined;
    const map = {
      triggerRepaint: () => undefined,
      getPixelRatio: () => 1,
      getLayer: () => layer,
      addLayer: (added: CustomLayerInterface) => (layer = added),
      removeLayer: () => (layer = undefined),
    } as unknown as MapLibreMap;
    const args = {
      defaultProjectionData: { mainMatrix: new Float64Array(16) },
    } as unknown as CustomRenderMethodInput;
    const released: string[] = [];
    const frame = packFrameOf({
      frame: {
        utmZone: 35,
        hemisphere: 'N',
        originEastingM: 500_000,
        originNorthingM: 4_200_000,
        widthM: 20_480,
        heightM: 20_480,
      },
    });
    const raster = (name: string, side: number): AnalysisRaster => ({
      id: 'view',
      order: 1,
      kind: 'view',
      frame,
      cellMm: 2000,
      originCol: 0,
      originRow: 0,
      cols: side,
      rows: side,
      data: new Uint8Array(side * side * 4),
      release: () => released.push(name),
    });
    const first = aContext();
    const analysis = createAnalysisLayer(
      map,
      () => undefined,
      () => true,
      () => PALETTE,
    );
    /** One frame of the map. */
    const render = (gl: WebGL2RenderingContext): void => {
      layer?.prerender?.(gl, args);
      layer?.render(gl, args);
    };
    analysis.setStyle('view', { looks: [{ color: [1, 0, 0, 1], pattern: 'solid' }] });
    analysis.upsert(raster('small', 256));
    render(first.gl);
    expect.soft([first.sent, first.draws(), released]).toEqual([[256], 1, []]);

    // On raised ground it is drawn into a tile, which is drawn anew once something of it changed.
    const revision = (): number => layer?.terrainTileRevision ?? 0;
    const before = revision();
    const tile = { tileID: { canonical: { x: 1, y: 2, z: 3 }, wrap: 0 }, width: 512 };
    layer?.renderToTerrainTile?.(first.gl, tile as never);
    expect.soft(first.draws()).toBe(2);
    analysis.setSmooth(false);
    expect.soft(revision()).toBe(before + 1);
    analysis.setStrength('view', 0.5);
    expect.soft(revision()).toBe(before + 2);

    // 25 MB take two frames of 16 MB, and the small one is drawn for as long.
    analysis.upsert(raster('large', 2500));
    render(first.gl);
    expect.soft([first.textures.size, first.draws(), released]).toEqual([2, 3, []]);
    render(first.gl);
    render(first.gl);
    expect.soft([first.textures.size, first.draws(), released]).toEqual([1, 5, ['small']]);
    expect.soft(first.sent.reduce((sum, rows) => sum + rows, 0)).toBe(256 + 2500);

    // A new context is filled from the bytes that are still held.
    layer = undefined;
    analysis.lost();
    analysis.restore();
    const second = aContext();
    render(second.gl);
    render(second.gl);
    expect.soft([second.textures.size, second.draws(), released]).toEqual([1, 1, ['small']]);

    analysis.remove('view');
    expect.soft(released).toEqual(['small', 'large']);

    // With the same cells over the bare ground, both go to the graphics card, and both are freed.
    const both = aContext();
    analysis.lost();
    analysis.upsert({ ...raster('both', 256), overGround: new Uint8Array(256 * 256 * 4) });
    render(both.gl);
    expect.soft([both.textures.size, both.sent, both.draws()]).toEqual([2, [256, 256], 1]);
    analysis.remove('view');
    render(both.gl);
    expect.soft(both.textures.size).toBe(0);
  },
);
