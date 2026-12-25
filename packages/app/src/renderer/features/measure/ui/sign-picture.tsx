import { MAP_COLORS, type MapColors } from '../lib/paints.ts';
import styles from './look.module.css';

type MapColor = Extract<keyof MapColors, `map-${string}` | 'paper-ink'>;

interface Stroke {
  readonly color: MapColor;
  readonly px: number;
  readonly dash?: string;
}

/** A sign of the map itself: lines over each other, or a patch of ground. */
export function SignPicture({
  ground = 'map-ground',
  strokes = [],
}: {
  readonly ground?: MapColor;
  readonly strokes?: readonly Stroke[];
}) {
  return (
    <svg className={styles['picture']} viewBox="0 0 56 24">
      <rect width={56} height={24} fill={MAP_COLORS[ground]} />
      {strokes.map(({ color, px, dash }) => (
        <path
          key={`${color} ${String(px)}`}
          d="M0 15C14 5 30 20 56 9"
          fill="none"
          stroke={MAP_COLORS[color]}
          strokeWidth={px}
          strokeDasharray={dash}
        />
      ))}
    </svg>
  );
}
