import { MARKER_PATHS } from '../lib/marker-pictures.ts';
import { colorOf, edgeOf, PALETTE } from '../lib/paints.ts';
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
        fill={colorOf(paint, PALETTE)}
        stroke={edgeOf(paint, PALETTE)}
        strokeWidth={1}
      />
    </svg>
  );
}
