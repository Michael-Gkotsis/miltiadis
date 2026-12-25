import type {
  CustomLayerInterface,
  CustomRenderMethodInput,
  Map as MapLibreMap,
} from 'maplibre-gl';
import { expect, test } from 'vitest';
import { COLORS } from '../../ui/tokens.ts';
import { createAirLayer } from './air-layer.ts';

test(
  'a line in the air has the scale of heights that the ground of the map has: that of the middle of the view',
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
    const members: Record<string, unknown> = {
      getUniformLocation: (_: unknown, name: string) => name,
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
    const air = createAirLayer(
      map,
      () => COLORS.dark,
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
        ...{ color: 'map-seen', isDashed: false, widthPx: 5 },
      },
    ]);
    layer?.render(gl, args);
    middle = 38.4;
    layer?.render(gl, args);
    // MapLibre: a metre is one part of the parallel of the middle of the view, 40,075 km at the equator.
    const metre = (latDeg: number): number =>
      1 / (2 * Math.PI * 6_378_137 * Math.cos((latDeg * Math.PI) / 180));
    expect.soft((scales[0] ?? 0) / (2 * metre(38))).toBeCloseTo(1, 6);
    expect.soft((scales[1] ?? 0) / (2 * metre(38.4))).toBeCloseTo(1, 6);
  },
);
