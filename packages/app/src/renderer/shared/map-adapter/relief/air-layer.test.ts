import type {
  CustomLayerInterface,
  CustomRenderMethodInput,
  Map as MapLibreMap,
} from 'maplibre-gl';
import { expect, test } from 'vitest';
import { COLORS } from '../../ui/tokens.ts';
import type { MapPalette } from '../style/look.ts';
import { createAirLayer } from './air-layer.ts';

test(
  'a line in the air has the scale of heights that the ground of the map has: that of the middle of the view, and the colours of the look',
  { tags: ['hot:los'] },
  () => {
    let layer: CustomLayerInterface | undefined;
    let middle = 38;
    const map = {
      triggerRepaint: () => undefined,
      getZoom: () => 12,
      getCenter: () => ({ lat: middle, lng: 24 }),
      getCanvas: () => ({ clientWidth: 800, clientHeight: 600 }),
      getLayer: () => layer,
      addLayer: (added: CustomLayerInterface) => (layer = added),
    } as unknown as MapLibreMap;
    const scales: number[] = [];
    const inks: number[][] = [];
    const members: Record<string, unknown> = {
      getUniformLocation: (_: unknown, name: string) => name,
      bufferData: (_: unknown, data: Float32Array) => {
        inks.push([...data.subarray(10, 13)]);
      },
      uniform1f: (at: string, value: number) => {
        if (at === 'u_up') scales.push(value);
      },
    };
    const gl = new Proxy(members, {
      get: (found, name: string) =>
        found[name] ?? (name.startsWith('create') ? () => ({}) : () => undefined),
    }) as unknown as WebGL2RenderingContext;
    const args = {
      defaultProjectionData: { mainMatrix: new Float64Array(16) },
    } as unknown as CustomRenderMethodInput;
    const place = { lonDeg: 24, heightM: 1500, footM: null };
    let palette: MapPalette = COLORS.dark;
    const air = createAirLayer(
      map,
      () => palette,
      () => 2,
      () => undefined,
      () => true,
    );
    air.setLines([
      {
        points: [
          { ...place, latDeg: 38.4 },
          { ...place, latDeg: 38.5 },
        ],
        color: 'map-seen',
        isDashed: false,
        widthPx: 5,
      },
    ]);
    layer?.render(gl, args);
    middle = 38.4;
    layer?.render(gl, args);
    palette = { ...COLORS.dark, 'map-seen': '#ff0000' };
    layer?.render(gl, args);
    // MapLibre: a metre is one part of the parallel of the middle of the view, 40,075 km at the equator.
    const metre = (latDeg: number): number =>
      1 / (2 * Math.PI * 6_378_137 * Math.cos((latDeg * Math.PI) / 180));
    expect.soft((scales[0] ?? 0) / (2 * metre(38))).toBeCloseTo(1, 6);
    expect.soft((scales[1] ?? 0) / (2 * metre(38.4))).toBeCloseTo(1, 6);
    // Painted anew for another look, and only then.
    expect.soft(inks).toHaveLength(2);
    expect.soft(inks[1]).toEqual([1, 0, 0]);
  },
);
