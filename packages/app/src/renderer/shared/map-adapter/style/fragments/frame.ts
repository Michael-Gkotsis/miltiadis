/**
 * The edge of the pack on the map: everything outside its frame is covered (M1 plan 3.4, 3.5).
 *
 * @remarks
 * Owns: the source and the layers of the cover, and the frame as WGS 84 corners.
 * Does not own: the frame (the manifest) or the elevation archive (the pack builder).
 * Runs in: Electron renderer.
 *
 * The display elevation is 0 m outside the frame, so hillshade draws a cliff along its edge, and a
 * source's bounds only choose tiles, not pixels. So the ground outside the frame is covered, and an
 * edge line is wide enough to cover the cliff's inner half: one elevation pixel, which grows on the
 * screen past the deepest zoom of the archive. Beside several packs there is no such line, since it would
 * lie over the ground of the next one: there the heights go on for a few pixels (`@miltiadis/domain/tiles`).
 */
import { geodeticFromGridMm, GeoStatus, InvariantError, packFrameOf } from '@miltiadis/domain';
import type { PackManifest } from '@miltiadis/domain';
import { outsideOf, type Convex } from '@miltiadis/domain/tiles';
import { MercatorCoordinate, type LayerSpecification, type SourceSpecification } from 'maplibre-gl';
import type { MapPalette } from '../look.ts';

/** A ring round the whole map, west to east at the south first. */
const WORLD: [number, number][] = [
  [-180, -85],
  [180, -85],
  [180, 85],
  [-180, 85],
  [-180, -85],
];

/** The corners of the frame as longitude and latitude, closed, from the south-west. */
function corners(manifest: PackManifest): [number, number][] {
  const frame = packFrameOf(manifest);
  const widthMm = frame.widthM * 1000;
  const heightMm = frame.heightM * 1000;
  const at = new Float64Array(2);
  // Clockwise, so that the ring is a hole in the ring round the map.
  const ring: [number, number][] = [
    [0, 0],
    [0, heightMm],
    [widthMm, heightMm],
    [widthMm, 0],
    [0, 0],
  ];
  return ring.map(([xMm, yMm]) => {
    // The corners of a parsed frame lie in its zone, so a failure here is a bug.
    if (geodeticFromGridMm(frame, xMm, yMm, at) !== GeoStatus.Ok) {
      throw new InvariantError('map.frame-corner');
    }
    return [at[1] ?? 0, at[0] ?? 0];
  });
}

/** The source of the cover beside several packs: all ground that none of them has. */
export function coverSource(frames: readonly Convex[]): SourceSpecification {
  const world = { west: 0, north: 0, east: 1, south: 1 };
  const coordinates = outsideOf(world, frames).map((piece) => {
    const ring = piece.map(([x, y]) => new MercatorCoordinate(x, y).toLngLat().toArray());
    return [[...ring, ...ring.slice(0, 1)]];
  });
  return {
    type: 'geojson',
    data: { type: 'Feature', properties: {}, geometry: { type: 'MultiPolygon', coordinates } },
  };
}

export function frameSource(manifest: PackManifest): SourceSpecification {
  const frame = corners(manifest);
  return {
    type: 'geojson',
    data: {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          properties: {},
          geometry: { type: 'Polygon', coordinates: [WORLD, frame] },
        },
        { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: frame } },
      ],
    },
  };
}

/** `demMaxZoom`: the deepest zoom of the elevation archive. */
export function frameLayers(palette: MapPalette, demMaxZoom: number): LayerSpecification[] {
  return [
    {
      id: 'frame-outside',
      type: 'fill',
      source: 'frame',
      filter: ['in', ['geometry-type'], ['literal', ['Polygon', 'MultiPolygon']]],
      paint: { 'fill-color': palette['map-outside'] },
    },
    {
      id: 'frame-edge',
      type: 'line',
      source: 'frame',
      filter: ['==', ['geometry-type'], 'LineString'],
      layout: { 'line-join': 'miter' },
      paint: {
        'line-color': palette['map-outside'],
        'line-width': [
          'interpolate',
          ['exponential', 2],
          ['zoom'],
          demMaxZoom,
          3,
          demMaxZoom + 8,
          3 * 256,
        ],
      },
    },
  ];
}
