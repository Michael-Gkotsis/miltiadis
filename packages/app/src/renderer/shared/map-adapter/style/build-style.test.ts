import { LAYER_GROUP_IDS, parsePackManifest, type PackManifest } from '@miltiadis/domain';
import { expect, test } from 'vitest';
import manifestText from '../../../../../e2e/fixtures/packs/fixture-tiny.tpack/manifest.json?raw';
import { buildStyle, type StyleOptions } from './build-style.ts';
import { groupOf } from './group.ts';
import type { MapLook } from './look.ts';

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
  tileUrl: (mountId, file) => `pmtiles://${mountId}/${file}/{z}/{x}/{y}`,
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
      basemap: { type: 'vector', tiles: ['pmtiles://0a/basemap.pmtiles/{z}/{x}/{y}'] },
      contours: { type: 'vector', minzoom: 11, maxzoom: 15 },
      elevation: { type: 'raster-dem', encoding: 'terrarium', tileSize: 512, maxzoom: 14 },
    });

    // The groups lie together and in their order.
    const groups = style.layers.map(groupOf).filter((group) => group !== undefined);
    expect.soft([...new Set(groups)]).toEqual(groups.filter((g, i) => g !== groups[i - 1]));
    expect
      .soft(groups)
      .toEqual([...groups].sort((a, b) => LAYER_GROUP_IDS.indexOf(a) - LAYER_GROUP_IDS.indexOf(b)));
    // Only the ground and the cover outside the frame cannot be switched off.
    const fixed = style.layers.filter((layer) => groupOf(layer) === undefined);
    expect.soft(fixed.map(({ id }) => id)).toEqual(['background', 'frame-outside', 'frame-edge']);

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

    // With no pack there is only the ground.
    expect.soft(buildStyle(null, OPTIONS)).toMatchObject({
      sources: {},
      layers: [{ id: 'background' }],
    });
  },
);
