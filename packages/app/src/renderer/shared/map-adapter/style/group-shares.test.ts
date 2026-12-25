import type { LayerGroupId } from '@miltiadis/domain';
import type { LayerSpecification, Map as MapLibreMap } from 'maplibre-gl';
import { expect, test } from 'vitest';
import { createGroupShares } from './group-shares.ts';
import { inGroup } from './group.ts';

const byZoom = (a: number, b: number) => ['interpolate', ['linear'], ['zoom'], 10, a, 16, b];

/** A map with contours and a hidden layer of roads, which keeps what is set on it. */
function fakeMap() {
  const layers = [
    ...inGroup<LayerSpecification>('contours', [
      {
        id: 'lines',
        type: 'line',
        source: 's',
        paint: { 'line-opacity': byZoom(0.4, 0.8) as unknown as number },
      },
      { id: 'heights', type: 'symbol', source: 's' },
    ]),
    ...inGroup<LayerSpecification>('roads', [{ id: 'roads', type: 'line', source: 's' }]),
  ];
  const paint = new Map<string, unknown>();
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
  } as unknown as MapLibreMap;
  const shares = createGroupShares(
    map,
    (id, isVisible) => visible.set(id, isVisible),
    (group: LayerGroupId) => group !== 'roads',
  );
  return { shares, visible, restyle, at: (key: string) => paint.get(key) };
}

test(
  'a layer that a video fades has its share of the opacity it was designed with, and gets back what the map had',
  { tags: ['hot:view'] },
  () => {
    const { shares, visible, at, restyle } = fakeMap();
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

    shares.set(new Map([['contours', 0]]));
    expect([visible.get('lines'), visible.get('roads')]).toEqual([false, false]);

    shares.set(new Map());
    expect(visible.get('lines')).toBe(true);
    expect(at('lines line-opacity')).toEqual(byZoom(0.4, 0.8));
    expect(at('roads line-opacity')).toBe(1);
  },
);
