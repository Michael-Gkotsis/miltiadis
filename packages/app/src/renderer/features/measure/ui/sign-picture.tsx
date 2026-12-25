import type { MapColor } from '@/shared/map-adapter/index.ts';
import { cssColor } from '@/shared/ui/index.ts';
import styles from './look.module.css';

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
      <rect width={56} height={24} fill={cssColor(ground)} />
      {strokes.map(({ color, px, dash }) => (
        <path
          key={`${color} ${String(px)}`}
          d="M0 15C14 5 30 20 56 9"
          fill="none"
          stroke={cssColor(color)}
          strokeWidth={px}
          strokeDasharray={dash}
        />
      ))}
    </svg>
  );
}
