/**
 * A style with larger lines and letters (M2 plan, T103).
 *
 * @remarks
 * Owns: which properties are sizes in pixels, and how each way to write one is multiplied.
 * Does not own: the style (`build-style.ts`) or the factor (the printed map).
 * Runs in: Electron renderer.
 *
 * The printed map draws at a closer zoom than its scale asks for, because the finest contours are only
 * in the closest tiles, and shrinks the result. Its lines and letters have to grow by the same factor.
 */
import type { LayerSpecification } from 'maplibre-gl';

/** Sizes in CSS pixels. Dashes, offsets of texts and blur of circles are measured in others and follow. */
const SIZES: ReadonlySet<string> = new Set([
  ...['line-width', 'line-gap-width', 'line-offset', 'line-blur'],
  ...['circle-radius', 'circle-stroke-width'],
  ...['text-size', 'text-halo-width', 'text-halo-blur', 'text-padding', 'symbol-spacing'],
  // A picture itself is made larger where it is added (`overlay.ts`), as a pattern has no size to grow.
  ...['icon-padding', 'icon-text-fit-padding'],
]);

/** `value` times `by`. An expression on the zoom may stand only outermost, so its results are multiplied. */
export function times(value: unknown, by: number): unknown {
  if (typeof value === 'number') return value * by;
  if (!Array.isArray(value)) return value;
  const [name] = value as readonly unknown[];
  if (typeof name === 'number') return value.map((part) => times(part, by));
  // ['interpolate', way, input, stop, result, …] and ['step', input, result, stop, result, …]
  const first = name === 'interpolate' ? 4 : name === 'step' ? 2 : null;
  if (first === null) return ['*', by, value];
  return value.map((part: unknown, i) =>
    i >= first && (i - first) % 2 === 0 ? times(part, by) : part,
  );
}

/** `layers` with every size multiplied by `by`. */
export function grown(layers: readonly LayerSpecification[], by: number): LayerSpecification[] {
  const part = (properties: object | undefined): object =>
    Object.fromEntries(
      Object.entries(properties ?? {}).map(([key, value]) => [
        key,
        SIZES.has(key) ? times(value, by) : (value as unknown),
      ]),
    );
  // SAFETY: only sizes change, each to the same kind of value.
  return layers.map((layer) => ({
    ...layer,
    paint: part(layer.paint),
    layout: part(layer.layout),
  }));
}
