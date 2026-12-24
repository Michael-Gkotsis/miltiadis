# Format: point instance buffer

The binary tick of the point layer: what a producer hands to either point path at each published tick. In memory only; it is never written to a file. Used by the R-1000 benchmark at M1 and extended by the unit layer at M3.

| | |
|---|---|
| Layout and writer | [`instance-buffer.ts`](../../packages/app/src/renderer/shared/map-adapter/points/instance-buffer.ts) (`MapAdapter.instanceWriter`) |
| Read by | `instanced-layer.ts` (path B, as vertex attributes) and `geojson-path.ts` (path A) |
| Plan | [M1 plan 3.10](../plans/M01-offline-map.md) |

One interleaved buffer, 24 bytes per instance, little-endian; 1,000 instances are 24,000 bytes a tick.

| Offset | Type | Field | Meaning |
|---:|---|---|---|
| 0 | `f32` x 2 | `prev` | Web Mercator world units (0 to 1, x east, y south) less the layer's origin, at the previous tick |
| 8 | `f32` x 2 | `curr` | The same, at this tick |
| 16 | `u16` | `prevHeading` | Binary angle, 65,536 per turn, clockwise from true north, at the previous tick |
| 18 | `u16` | `currHeading` | The same, at this tick |
| 20 | `u8` | `icon` | 0 to 3, a picture of the layer's atlas |
| 21 | `u8` | `flags` | Bit 0: stand at `curr` for the whole tick (no interpolation). Bit 1: hidden |
| 22 | `u16` | padding | Zero |

## Coordinates

The producer gives places in grid millimetres of a terrain pack's frame and headings from grid north. The writer turns them into Web Mercator through a lattice of 65 by 65 nodes over the rectangle that the producer names (`mercator-grid.ts`), built once with the domain projection, and adds the convergence at the middle of the rectangle to each heading. The origin of the offsets is the middle of the rectangle. Within 20 km of it an `f32` offset resolves about a millimetre on the ground.

The buffer is display data: nothing read from it returns to an engine.
