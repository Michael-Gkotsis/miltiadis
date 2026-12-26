import { LAYER_GROUP_IDS, parsePackManifest, type PackManifest } from '@miltiadis/domain';
import { expect, test } from 'vitest';
import manifestText from '../../../../../e2e/fixtures/packs/fixture-tiny.tpack/manifest.json?raw';
import { buildStyle, DIVIDER_LAYER, type StyleOptions } from './build-style.ts';
import { forPaper } from './for-paper.ts';
import { groupOf } from './group.ts';
import type { MapLook, MapPalette } from './look.ts';
import { createOverlays, isUpright, type OverlayData } from './overlay.ts';

function fixture(): PackManifest {
  const parsed = parsePackManifest(new TextEncoder().encode(manifestText));
  if (!parsed.ok) throw parsed.error;
  return parsed.value;
}

// Every colour is its own token name, so that the style can be read for them.
const PALETTE = new Proxy({} as MapLook['palette'], { get: (_, name) => String(name) });

const OPTIONS: StyleOptions = {
  look: { palette: PALETTE, textPx: { large: 13, medium: 12, small: 11, line: 10 } },
  hidden: new Set(),
};

test(
  'the style of a pack names no server, draws every archive by groups and follows the language',
  { tags: ['security'] },
  () => {
    const manifest = fixture();
    const style = buildStyle({ mountId: '0a', manifest, labelLocale: 'en' }, OPTIONS);

    // SECURITY: no glyphs, no sprite, and nothing but the pack protocol to ask.
    expect.soft(style).not.toHaveProperty('glyphs');
    expect.soft(style).not.toHaveProperty('sprite');
    expect.soft(JSON.stringify(style)).not.toMatch(/https?:/);
    expect.soft(style.sources).toMatchObject({
      basemap: { type: 'vector', tiles: ['pmtiles://map/basemap/{z}/{x}/{y}'] },
      contours: { type: 'vector', minzoom: 11, maxzoom: 15 },
      elevation: { type: 'raster-dem', encoding: 'terrarium', tileSize: 512, maxzoom: 14 },
    });

    // The groups lie together and in their order: first all that is painted, then all that is written.
    const known: readonly string[] = LAYER_GROUP_IDS;
    const words = style.layers.findIndex(({ type }) => type === 'symbol');
    for (const part of [style.layers.slice(0, words), style.layers.slice(words)]) {
      const groups = part.map(groupOf).filter((group) => group !== undefined);
      expect.soft(groups).toEqual([...groups].sort((a, b) => known.indexOf(a) - known.indexOf(b)));
    }
    expect.soft(style.layers.slice(words).every(({ type }) => type === 'symbol')).toBe(true);
    // Only the ground and the cover outside the frame cannot be switched off.
    const fixed = style.layers.filter((layer) => groupOf(layer) === undefined);
    expect.soft(fixed.map(({ id }) => id)).toEqual(['background', 'frame-outside', 'frame-edge']);
    // On paper that cover is blank, and nothing of its colour is left.
    const onPaper = forPaper(style.layers, { hasLighterHills: false });
    expect.soft(JSON.stringify(onPaper)).not.toContain('map-outside');

    // The builder splits contours into three disjoint layers, so all three are drawn.
    const drawn = style.layers.map((layer) =>
      'source-layer' in layer ? layer['source-layer'] : '',
    );
    expect.soft(drawn).toEqual(expect.arrayContaining(['contour_5', 'contour_25', 'contour_100']));

    // A name follows the language of the interface, and one font stack draws every name.
    const nameOf = (locale: 'en' | 'el') => {
      const layers = buildStyle({ mountId: '0a', manifest, labelLocale: locale }, OPTIONS).layers;
      return JSON.stringify(layers.find(({ id }) => id === 'place-name')?.layout);
    };
    expect.soft(nameOf('el')).toContain('["coalesce",["get","name_el"],["get","name"]');
    expect.soft(nameOf('en')).toContain('["coalesce",["get","name_en"],["get","name"]]');
    expect.soft(nameOf('en')).not.toContain('name_el');
    const fonts = style.layers.flatMap((layer) =>
      layer.type === 'symbol' ? [JSON.stringify(layer.layout?.['text-font'])] : [],
    );
    expect.soft([...new Set(fonts)]).toEqual(['["Inter Medium","Inter"]']);

    // A hidden group is hidden from the first frame.
    const without = buildStyle(
      { mountId: '0a', manifest, labelLocale: 'en' },
      { ...OPTIONS, hidden: new Set(['contours']) },
    );
    const hidden = without.layers.filter((layer) => layer.layout?.visibility === 'none');
    expect.soft([...new Set(hidden.map(groupOf))]).toEqual(['contours']);
    expect.soft(hidden).toHaveLength(style.layers.filter((l) => groupOf(l) === 'contours').length);

    // The flat map loads no heights to raise the ground to; the raised one has a source of its own for them.
    expect.soft(style).not.toHaveProperty('terrain');
    expect.soft(style.sources).not.toHaveProperty('terrain');
    const pack = { mountId: '0a', manifest, labelLocale: 'en' } as const;
    const raised = buildStyle(pack, { ...OPTIONS, relief: 2 });
    expect.soft(raised.terrain).toEqual({ source: 'terrain', exaggeration: 2 });
    expect.soft(raised.sources['terrain']).toEqual(raised.sources['elevation']);
    // With trees and buildings in the pack, the ground is raised to them, and only then.
    const [, , bare] = manifest.layers;
    if (bare?.key !== 'elevation') throw new Error('the fixture has heights');
    const surface = { ...bare, key: 'surface', path: 'surface.pmtiles' } as const;
    const built = { ...pack, manifest: { ...manifest, layers: [...manifest.layers, surface] } };
    expect.soft(buildStyle(built, OPTIONS)).toEqual(style);
    const onSurface = buildStyle(built, { ...OPTIONS, relief: 1 });
    expect.soft(onSurface.sources[onSurface.terrain?.source ?? '']).toMatchObject({
      tiles: ['pmtiles://map/relief/{z}/{x}/{y}'],
    });
    // Unless the bare ground is wanted; under one name for both, MapLibre would keep the ground that it has.
    const bared = buildStyle(built, { ...OPTIONS, relief: 1, hasObjects: false });
    expect.soft(bared.sources[bared.terrain?.source ?? '']).toEqual(raised.sources['elevation']);
    expect.soft(bared.terrain?.source).not.toBe(onSurface.terrain?.source);
    // Added heights bring a source of their own; the hillshade keeps that of the pack.
    const ground = { id: 'ground-1', tileUrl: 'ground://1/{z}/{x}/{y}', maxZoom: 17 };
    const better = buildStyle(pack, { ...OPTIONS, relief: 1, ground });
    expect.soft(better.terrain?.source).toBe('ground-1');
    expect
      .soft(better.sources['ground-1'])
      .toMatchObject({ tiles: ['ground://1/{z}/{x}/{y}'], minzoom: 5, maxzoom: 17 });
    // What lies on the ground comes before all that stands on it, or every tile would be painted many times.
    const kinds = raised.layers.map(({ type }) => type === 'symbol' || type === 'circle');
    expect.soft(kinds.indexOf(true)).toBe(kinds.lastIndexOf(false) + 1);
    // They are the same layers but for the one that keeps drawings apart from the pack, and in both words along lines stand up to the reader when the map is tilted.
    const shared = raised.layers.filter(({ id }) => id !== DIVIDER_LAYER);
    expect.soft(new Set(shared)).toEqual(new Set(style.layers));
    const alongLines = ['contour_25-height', 'contour_100-height', 'road-name'];
    const standing = style.layers.filter(
      ({ layout }) =>
        layout !== undefined &&
        'text-pitch-alignment' in layout &&
        layout['text-pitch-alignment'] === 'viewport',
    );
    expect.soft(standing.map(({ id }) => id)).toEqual(expect.arrayContaining(alongLines));

    // A photo lies over what it shows itself and under the roads, which are thinner while it is shown.
    const [elevation] = manifest.layers;
    if (elevation === undefined) throw new Error('the fixture has layers');
    const photo = { ...elevation, key: 'imagery', path: 'imagery.pmtiles' } as const;
    const withPhoto = { ...pack, manifest: { ...manifest, layers: [...manifest.layers, photo] } };
    const over = buildStyle(withPhoto, OPTIONS).layers;
    const order = [...new Set(over.map(groupOf))].filter((group) => group !== undefined);
    const at = order.indexOf('imagery');
    expect
      .soft(order.slice(0, at).sort())
      .toEqual(['buildings', 'hillshade', 'landcover', 'water']);
    const paints = (layers: typeof over) =>
      layers.filter((layer) => groupOf(layer) === 'roads').map(({ paint }) => paint ?? {});
    const plain = buildStyle(withPhoto, { ...OPTIONS, hidden: new Set(['imagery']) }).layers;
    expect.soft(paints(plain)).toEqual(paints(style.layers));
    expect.soft(paints(over)).not.toEqual(paints(plain));
    // Switching sets the same properties one by one, so neither look may name one that the other lacks.
    const names = (layers: typeof over) => paints(layers).map((paint) => Object.keys(paint));
    expect.soft(names(over)).toEqual(names(plain));

    // With no pack there is only the ground, and what an overlay puts on it.
    expect.soft(buildStyle(null, OPTIONS)).toMatchObject({
      sources: {},
      layers: [{ id: 'background' }],
    });
  },
);

test(
  'estimated buildings are blocks and woods raise and tint the ground in 3D alone, and never on a measured surface',
  { tags: ['hot:view'] },
  () => {
    const manifest = fixture();
    const [first] = manifest.layers;
    if (first === undefined) throw new Error('the fixture has layers');
    const vectorLayers = ['buildings', 'woods'];
    const objects = { ...first, key: 'objects', path: 'objects.pmtiles', vectorLayers } as const;
    const surface = { ...first, key: 'surface', path: 'surface.pmtiles' } as const;
    const blocksIn = (
      added: readonly (typeof objects | typeof surface)[],
      options: Pick<StyleOptions, 'relief' | 'hasObjects'>,
    ) => {
      const coarse = manifest.layers.map((layer) =>
        layer.key === 'elevation' ? { ...layer, maxZoom: 12 } : layer,
      );
      const pack = { ...manifest, layers: [...coarse, ...added] };
      const { layers, sources, terrain } = buildStyle(
        { mountId: '0a', manifest: pack, labelLocale: 'en' },
        { ...OPTIONS, ...options },
      );
      const blocks = layers.filter((layer) => groupOf(layer) === 'blocks');
      // Without blocks their archive is not read either.
      expect.soft('objects' in sources).toBe(blocks.length > 0);
      const names = blocks.map((layer) => 'source-layer' in layer && layer['source-layer']);
      // Woods need finer ground than the heights of the pack, which end at zoom 12.
      const hasWoods = names.includes('woods');
      const ground = terrain && sources[terrain.source];
      const depth = ground?.type === 'raster-dem' ? ground.maxzoom : undefined;
      expect.soft(depth === 14).toBe(hasWoods);
      return names;
    };
    expect.soft(blocksIn([objects], { relief: 1 })).toEqual(['woods', 'buildings']);
    expect.soft(blocksIn([objects], { relief: null })).toEqual([]);
    expect.soft(blocksIn([objects], { relief: 1, hasObjects: false })).toEqual([]);
    expect.soft(blocksIn([objects, surface], { relief: 1 })).toEqual([]);
    // A pack may have outlines and no map of trees.
    const houses = { ...objects, vectorLayers: ['buildings'] };
    expect.soft(blocksIn([houses], { relief: 1 })).toEqual(['buildings']);
  },
);

test(
  'an overlay lies over the pack and under its names, and every new style has its latest data',
  { tags: ['hot:view'] },
  () => {
    const manifest = fixture();
    const set: OverlayData[] = [];
    let isSourceThere = false;
    let restyles = 0;
    let palette = { 'map-drawing': '#aa0000' } as MapPalette;
    const woken: string[] = [];
    const overlays = createOverlays(
      () =>
        isSourceThere
          ? { setData: (data: OverlayData) => Promise.resolve(set.push(data)) }
          : undefined,
      () => palette,
      () => (restyles += 1),
      ({ id }) => woken.push(id),
    );
    // Added in the other order than their groups lie.
    const measure = overlays.createGeoJsonOverlay('lines', 'measure', (colors) => [
      { id: 'line', type: 'line', paint: { 'line-color': colors['map-drawing'] } },
      { id: 'line-label', type: 'symbol' },
      { id: 'corner', type: 'circle' },
    ]);
    const grid = overlays.createGeoJsonOverlay('grid', 'mgrs-grid', [
      { id: 'label', type: 'symbol', layout: { 'text-field': 'x' } },
      { id: 'grid-line', type: 'line' },
    ]);
    const data: OverlayData = {
      type: 'FeatureCollection',
      features: [
        { type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: [24, 38] } },
      ],
    };
    // Set while the style that will hold it is still loading: nothing to draw on yet.
    grid.setData(data);
    expect.soft(set).toEqual([]);

    const style = buildStyle(
      { mountId: '0a', manifest, labelLocale: 'en' },
      { ...OPTIONS, overlays: overlays.all, hidden: new Set(['measure']) },
    );
    // A line that is drawn covers no name of the map; its own words and points lie over those.
    const names = ['contour_25-height', 'contour_100-height', 'road-name', 'place-name'];
    const top = style.layers.slice(-names.length - 5);
    expect
      .soft(top.map(({ id }) => id))
      .toEqual(['grid-line', 'line', ...names, 'label', 'line-label', 'corner']);
    expect
      .soft([top[0], top[1], top.at(-3)])
      .toMatchObject([
        { source: 'grid' },
        { source: 'lines', layout: { visibility: 'none' } },
        { source: 'grid', layout: { 'text-font': ['Inter Medium', 'Inter'] } },
      ]);
    expect
      .soft([top[0], top[1]].map((layer) => layer && groupOf(layer)))
      .toEqual(['mgrs-grid', 'measure']);
    expect.soft(style.sources['grid']).toEqual({ type: 'geojson', data });

    // Each style has the colours of its moment.
    const colorNow = () => [...overlays.all][0]?.layersIn(palette)[0]?.paint;
    expect.soft(colorNow()).toEqual({ 'line-color': '#aa0000' });
    palette = { 'map-drawing': '#0000aa' } as MapPalette;
    expect.soft(colorNow()).toEqual({ 'line-color': '#0000aa' });

    // On raised ground each run of flat layers costs a texture for every tile: the grid is painted with the
    // pack, and an overlay without a feature sleeps until its first one, and then stays. What is drawn has a
    // run of its own, so that a change of it does not paint the pack anew.
    const raised = () =>
      buildStyle(
        { mountId: '0a', manifest, labelLocale: 'en' },
        { ...OPTIONS, overlays: overlays.all, relief: 1 },
      ).layers;
    const flat = raised().filter((layer) => !isUpright(layer));
    expect.soft(flat.at(-1)).toMatchObject({ id: 'line', layout: { visibility: 'none' } });
    expect.soft(raised().find(({ id }) => id === 'grid-line')?.layout?.visibility).toBeUndefined();
    expect
      .soft(raised().findIndex(({ id }) => id === 'grid-line'))
      .toBeLessThan(raised().findIndex(isUpright));
    const upright = raised().filter(isUpright);
    expect.soft(upright[0]?.id).toBe(DIVIDER_LAYER);
    const ids = raised().map(({ id }) => id);
    expect.soft(ids[ids.indexOf(DIVIDER_LAYER) + 1]).toBe('line');
    expect.soft(ids.indexOf('line')).toBeLessThan(ids.indexOf('contour_25-height'));
    measure.setData(data);
    measure.setData({ type: 'FeatureCollection', features: [] });
    expect.soft(woken).toEqual(['grid', 'lines']);
    expect.soft(raised().find(({ id }) => id === 'line')?.layout?.visibility).toBeUndefined();
    overlays.settle();
    expect.soft(raised().find(({ id }) => id === 'line')?.layout?.visibility).toBe('none');

    isSourceThere = true;
    overlays.restore();
    expect.soft(set).toContain(data);
    measure.remove();
    grid.remove();
    expect.soft(overlays.all.size).toBe(0);
    expect.soft(restyles).toBe(4);
  },
);

test(
  'map sheets lie over all of the pack in their order, and names leave only where one hides the map',
  { tags: ['hot:view'] },
  () => {
    const pack = { mountId: '0a', manifest: fixture(), labelLocale: 'en' } as const;
    const outline = [
      [24, 38.01],
      [24.01, 38.01],
      [24.01, 38],
      [24, 38],
    ] as const;
    const sheet = {
      mountId: '0a',
      minZoom: 10,
      maxZoom: 16,
      outline,
      strength: 1,
      hidesMap: false,
      bounds: [24, 38, 24.01, 38.01],
    } as const;
    const lower = { ...sheet, key: 's0001-aa', path: 'sheets/s0001/sheet.pmtiles', strength: 0.4 };
    const upper = { ...sheet, key: 's0002-bb', path: 'sheets/s0002/sheet.pmtiles' };
    const layersOf = (sheets: StyleOptions['sheets'] = []) =>
      buildStyle(pack, { ...OPTIONS, sheets }).layers;
    const isUp = (id: string) => layersOf().some((layer) => layer.id === id && isUpright(layer));

    const seeThrough = layersOf([lower, upper]);
    const ids = seeThrough.map(({ id }) => id);
    const at = ids.indexOf('sheet-s0001-aa');
    expect.soft(ids[at + 1]).toBe('sheet-s0002-bb');
    expect.soft(ids.slice(0, at).some(isUp)).toBe(false);
    expect.soft(ids.slice(at + 2).every(isUp)).toBe(true);
    expect.soft(seeThrough[at]?.paint).toMatchObject({ 'raster-opacity': 0.4 });
    // Every name of the pack is still there, wherever it stands.
    const names = (layers: ReturnType<typeof layersOf>) =>
      Object.fromEntries(
        layers.flatMap((layer) =>
          layer.type === 'symbol' ? [[layer.id, JSON.stringify(layer.filter)]] : [],
        ),
      );
    expect.soft(names(seeThrough)).toEqual(names(layersOf()));

    const hiding = layersOf([{ ...lower, hidesMap: true }, upper]);
    const from = hiding.findIndex(({ id }) => id === 'sheet-s0001-aa-ground');
    // The white under it is whole, however weakly the sheet itself is shown.
    expect.soft(hiding[from]?.paint).not.toHaveProperty('raster-opacity');
    expect.soft(hiding[from + 1]?.id).toBe('sheet-s0001-aa');
    const kept = Object.values(names(hiding));
    expect.soft(kept.length).toBe(Object.keys(names(layersOf())).length);
    expect.soft(kept.every((filter) => filter.includes('"within"'))).toBe(true);
    expect.soft(kept[0]).toContain('[[[[24,38.01],[24.01,38.01],[24.01,38],[24,38],[24,38.01]]]]');
  },
);
