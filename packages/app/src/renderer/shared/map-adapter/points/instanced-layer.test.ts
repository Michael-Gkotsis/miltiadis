import type {
  CustomLayerInterface,
  CustomRenderMethodInput,
  Map as MapLibreMap,
} from 'maplibre-gl';
import { expect, test } from 'vitest';
import type { MapPalette } from '../style/look.ts';
import { createPointPaths } from './point-paths.ts';

/** A context that counts its objects and calls; every other member does nothing. */
function aContext() {
  const live = new Set<object>();
  const uploads: number[] = [];
  let draws = 0;
  const members: Record<string, unknown> = {
    bufferSubData: (_target: number, _at: number, data: Uint8Array, from: number, length: number) =>
      uploads.push(data.subarray(from, from + length).byteLength),
    drawArraysInstanced: () => {
      draws += 1;
    },
  };
  const gl = new Proxy(members, {
    get(found, name: string) {
      if (name in found) return found[name];
      // Shaders are left out: the path deletes each as soon as the program holds it.
      if (/^create(Program|Buffer|Texture|VertexArray)$/.test(name)) {
        return () => {
          const made = {};
          live.add(made);
          return made;
        };
      }
      if (/^delete(Program|Buffer|Texture|VertexArray)$/.test(name)) {
        return (made: object) => live.delete(made);
      }
      if (name === 'createShader') return () => ({});
      return /^[A-Z_0-9]+$/.test(name) ? 1 : () => undefined;
    },
  }) as unknown as WebGL2RenderingContext;
  return { gl, live, uploads, draws: () => draws };
}

/** The members of the map that a point path uses. */
function aMap() {
  const layers = new Map<string, CustomLayerInterface>();
  let repaints = 0;
  const map = {
    triggerRepaint: () => (repaints += 1),
    getCenter: () => ({ lat: 38, lng: 24 }),
    getCanvas: () => ({ clientWidth: 800, clientHeight: 600 }),
    getLayer: (id: string) => layers.get(id),
    addLayer: (layer: CustomLayerInterface) => layers.set(layer.id, layer),
    removeLayer: (id: string) => {
      layers.get(id)?.onRemove?.(map as unknown as MapLibreMap, undefined as never);
      layers.delete(id);
    },
  };
  const args = {
    defaultProjectionData: { mainMatrix: new Float64Array(16) },
  } as unknown as CustomRenderMethodInput;
  return {
    map: map as unknown as MapLibreMap,
    layers,
    repaints: () => repaints,
    /** One frame: each layer on the map renders once. */
    frame: (gl: WebGL2RenderingContext) => {
      for (const layer of layers.values()) layer.render(gl, args);
    },
  };
}

const PALETTE = new Proxy({}, { get: () => '#336699' }) as MapPalette;

test(
  'path B uploads 24 bytes a point once a tick, draws once a frame and outlives style and context',
  { tags: ['hot:view'] },
  () => {
    const { map, layers, frame, repaints } = aMap();
    const first = aContext();
    const paths = createPointPaths(
      map,
      () => PALETTE,
      () => true,
    );
    const path = paths.add('instanced', { origin: { x: 0.5, y: 0.4 }, capacity: 1000 });
    const tick = { buffer: new ArrayBuffer(24_000), count: 1000, tickId: 1 };

    void path.publish(tick);
    frame(first.gl);
    path.setAlpha(0.5);
    frame(first.gl);
    path.setAlpha(0.5);
    expect(path.counters()).toEqual({
      draws: 2,
      uploads: 1,
      uploadBytes: 24_000,
      droppedTicks: 0,
    });
    // An unchanged blend asks for no frame (one for the publish, one for the blend).
    expect(repaints()).toBe(2);
    expect(first.uploads).toEqual([24_000]);
    const objects = first.live.size;
    expect(objects).toBe(5);

    // `setStyle` drops the layer without `onRemove`: it comes back with the same objects.
    layers.clear();
    paths.restore();
    frame(first.gl);
    expect([first.live.size, first.draws(), first.uploads.length]).toEqual([objects, 3, 1]);

    // A lost context: MapLibre removes the layer, and the next one is filled with the newest tick.
    for (const id of layers.keys()) map.removeLayer(id);
    paths.lost();
    const second = aContext();
    paths.restore();
    frame(second.gl);
    expect([second.live.size, second.uploads, second.draws()]).toEqual([objects, [24_000], 1]);

    path.remove();
    expect([layers.size, second.live.size]).toEqual([0, 0]);
  },
);
