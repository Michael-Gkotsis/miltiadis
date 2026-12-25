import { expect, test } from 'vitest';
import { selectionsOf } from './feature-rules.ts';

/** The kinds that a layer is taken for, by its name, its geometry and its columns. */
const kindsOf = (name: string, geometry: string, fields: string[], file = 'data'): string[] =>
  selectionsOf({ name, file, geometry, fields }).map(({ kind }) => kind);

test(
  'a layer is recognised by its tags, its extract columns, its codes or its name, and else left out',
  { tags: ['format'] },
  () => {
    const osm = ['highway', 'waterway', 'natural', 'landuse', 'building', 'name'];
    expect(kindsOf('lines', 'LineString', osm)).toEqual(['road', 'waterway']);
    expect(kindsOf('areas', 'MultiPolygon', osm)).toEqual(['building', 'water', 'landcover']);
    expect(kindsOf('everything', 'Geometry', osm)).toHaveLength(6);
    // The extracts of OpenStreetMap as shapefiles.
    expect(kindsOf('gis_osm_roads_free_1', 'LineString', ['fclass'])).toEqual(['road']);
    expect(kindsOf('gis_osm_water_a_free_1', 'Polygon', ['fclass'])).toEqual(['water']);
    // A name in Greek, of the layer or of its file.
    expect(kindsOf('Οδικό δίκτυο', 'LineString', ['ID'])).toEqual(['road']);
    expect(kindsOf('data', 'Point', ['ONOMA'], 'Οικισμοί')).toEqual(['place']);
    expect(kindsOf('CLC2018_GR', 'MultiPolygon', ['Code_18'])).toEqual(['landcover']);
    // Nothing says what it is; roads are lines, not areas.
    expect(kindsOf('layer1', 'LineString', ['id', 'length'])).toEqual([]);
    expect(kindsOf('roads', 'Polygon', ['id'])).toEqual([]);
  },
);
