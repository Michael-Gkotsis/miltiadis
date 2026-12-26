import type { LayerSpecification, Map as MapLibreMap } from 'maplibre-gl';
import { expect, test } from 'vitest';
import { createGroupShares } from './group-shares.ts';
import { asideFrom, sheetLayers, type MapSheetLayer } from './fragments/sheets.ts';
import { inGroup, type MapGroupId } from './group.ts';

const byZoom = (a: number, b: number) => ['interpolate', ['linear'], ['zoom'], 10, a, 16, b];

const SHEET: MapSheetLayer = {
  key: 's0001',
  mountId: '0a',
  path: 'sheets/s0001/sheet.pmtiles',
  minZoom: 8,
  maxZoom: 16,
  bounds: [24, 38, 24.1, 38.1],
  outline: [
    [24, 38],
    [24.1, 38],
    [24.1, 38.1],
  ],
  strength: 0.8,
  hidesMap: true,
};

/** A map with a sheet, contours and a hidden layer of roads, which keeps what is set on it. */
function fakeMap() {
  const layers = asideFrom(
    [SHEET],
    [
      ...inGroup<LayerSpecification>('contours', [
        {
          id: 'lines',
          type: 'line',
          source: 's',
          paint: { 'line-opacity': byZoom(0.4, 0.8) as unknown as number },
        },
        { id: 'heights', type: 'symbol', source: 's' },
      ]),
      ...sheetLayers([SHEET], 1),
      ...inGroup<LayerSpecification>('roads', [{ id: 'roads', type: 'line', source: 's' }]),
      ...inGroup<LayerSpecification>('blocks', [
        {
          id: 'trees',
          type: 'fill-extrusion',
          source: 's',
          paint: { 'fill-extrusion-opacity': 0.5 },
        },
      ]),
    ],
  );
  const paint = new Map<string, unknown>();
  const filters = new Map<string, unknown>(
    layers.map((layer) => [layer.id, 'filter' in layer ? layer.filter : undefined]),
  );
  const restyle = (): void => {
    paint.clear();
    for (const [key, value] of layers.flatMap(({ id, paint: its }) =>
      Object.entries(its ?? {}).map(([name, value]) => [`${id} ${name}`, value] as const),
    ))
      paint.set(key, value);
  };
  restyle();
  const visible = new Map([
    ['lines', true],
    ['heights', true],
    ['roads', false],
  ]);
  const map = {
    getLayersOrder: () => layers.map(({ id }) => id),
    getLayer: (id: string) => layers.find((layer) => layer.id === id),
    getPaintProperty: (id: string, name: string) => paint.get(`${id} ${name}`),
    setPaintProperty: (id: string, name: string, value: unknown) =>
      paint.set(`${id} ${name}`, value),
    getFilter: (id: string) => filters.get(id),
    setFilter: (id: string, filter: unknown) => filters.set(id, filter),
  } as unknown as MapLibreMap;
  const shares = createGroupShares(
    map,
    (id, isVisible) => visible.set(id, isVisible),
    (group: MapGroupId) => group !== 'roads',
  );
  return { shares, visible, filters, restyle, at: (key: string) => paint.get(key) };
}

test(
  'a layer that a video fades has its share of the opacity it was designed with, and gets back what the map had',
  { tags: ['hot:view'] },
  () => {
    const { shares, visible, filters, at, restyle } = fakeMap();
    // Blocks go by their strength alone: the ground says whether they are there.
    shares.set(new Map([['blocks', 0]]));
    expect([at('trees fill-extrusion-opacity'), visible.has('trees')]).toEqual([0, false]);
    shares.set(new Map());
    expect(at('trees fill-extrusion-opacity')).toBe(0.5);
    shares.set(
      new Map([
        ['contours', 0.5],
        ['roads', 0.25],
      ]),
    );
    // Halved within the zoom, which may stand only outermost.
    expect(at('lines line-opacity')).toEqual(byZoom(0.2, 0.4));
    expect(at('heights text-opacity')).toBe(0.5);
    // A layer that is hidden in the window is there when the video shows it.
    expect([visible.get('roads'), at('roads line-opacity')]).toEqual([true, 0.25]);

    // After a new style, which brings its own opacities.
    restyle();
    shares.again();
    expect(at('lines line-opacity')).toEqual(byZoom(0.2, 0.4));

    // A sheet over the map fades with the white under it, and gives the names their place back at the end.
    shares.set(new Map([['sheets', 0.5]]));
    expect([at('sheet-s0001 raster-opacity'), at('sheet-s0001-ground raster-opacity')]).toEqual([
      0.4, 0.5,
    ]);
    shares.set(new Map([['sheets', 0]]));
    expect(filters.get('heights')).toBeNull();

    shares.set(new Map([['contours', 0]]));
    expect([visible.get('lines'), visible.get('roads')]).toEqual([false, false]);

    shares.set(new Map());
    expect(visible.get('lines')).toBe(true);
    expect(at('lines line-opacity')).toEqual(byZoom(0.4, 0.8));
    expect(at('roads line-opacity')).toBe(1);
    expect(filters.get('heights')).not.toBeNull();
  },
);
