# Format: a cell of a viewshed (version 1)

The 32-bit word that the viewshed kernels write for each cell, that the layer cache keeps, and that the shader of the map reads. It is in memory only; no file holds it.

| Bits | Type | Field |
|---|---|---|
| 0 to 15 | `i16` | `required`: height above the ground from which a target is seen, in centimetres, rounded up |
| 16 to 23 | `u8` | `crit`: where the sample lies that decides, as a share of the way to the cell, in parts of 255, rounded up |
| 24 to 27 | `u4` | `rank`: the worst source on the way; 15 when one states no error |
| 28 to 31 | | Zero |

`required` has four values with a meaning of their own:

| Value | Meaning |
|---|---|
| -32,768 | Not known: a height is missing on the way |
| -32,767 | Nothing can block; also for all that is lower |
| 32,766 | For all that is higher |
| 32,767 | Outside the range that was asked for |

## The class of a cell

For a target `t` millimetres above the ground, with `margins[rank]` in millimetres:

1. `spare = t - 10 * required`. The target is seen when `spare` is 0 or more.
2. `gap = floor(spare * crit / 255)`, the gap at the deciding sample.
3. When `gap` is within `margins[rank]` of 0 and `rank` is not 15, the answer is uncertain.

A cell beside the eye (`required` -32,767 and `crit` 0) is always seen. When a height is cut at a limit, `crit` grows by as much, so that `gap` stays what it was.

Code: `packages/terrain/src/kernels/ts/viewshed-r2.ts` (`answerOf`), `classify.ts`, their Rust twins, and the shader in `packages/app/src/renderer/shared/map-adapter/analysis/shaders.ts`. Decision: [ADR-0063](../decisions/0063-viewsheds-by-rays-in-bands.md).
