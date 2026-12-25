import { MARKER_PATHS } from '../lib/marker-pictures.ts';
import { edgeOf, PAINT_COLORS, PLAIN_COLOR } from '../lib/paints.ts';
import type { MarkerIcon, Paint } from '../model/measurement.ts';
import styles from './look.module.css';

/** A marker on the colour of the ground of the map. */
export function MarkerPicture({
  icon,
  paint,
}: {
  readonly icon: MarkerIcon;
  readonly paint: Paint | null;
}) {
  return (
    <svg className={styles['marker']} viewBox="0 0 24 24">
      <path
        d={MARKER_PATHS[icon]}
        fill={paint === null ? PLAIN_COLOR : PAINT_COLORS[paint]}
        stroke={edgeOf(paint)}
        strokeWidth={1}
      />
    </svg>
  );
}
