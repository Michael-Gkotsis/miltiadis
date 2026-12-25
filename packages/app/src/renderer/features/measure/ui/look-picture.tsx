import type { ReactNode } from 'react';
import { marksOf } from '../lib/marks.ts';
import { DASHES } from '../lib/overlay-layers.ts';
import { edgeOf, PAINT_COLORS, PLAIN_COLOR } from '../lib/paints.ts';
import type { Fill, Look } from '../model/look.ts';
import type { Paint } from '../model/measurement.ts';
import styles from './look.module.css';

/** UNITS: CSS pixels. */
const [WIDTH, HEIGHT, INSET] = [56, 24, 6];
/** A line at the equator, where a pixel of the picture is a metre: the marks are those of the map. */
const DEGREES_PER_PX = 1 / 111_320;

interface LinePictureProps {
  readonly look: Pick<Look, 'line' | 'start' | 'end' | 'widthPx'>;
  readonly paint: Paint | null;
}

const middle = HEIGHT / 2;

const pathOf = (places: readonly { lonDeg: number; latDeg: number }[]): string =>
  places
    .map(({ lonDeg, latDeg }, i) => {
      const x = lonDeg / DEGREES_PER_PX;
      const y = middle - latDeg / DEGREES_PER_PX;
      return `${i === 0 ? 'M' : 'L'}${x.toFixed(2)} ${y.toFixed(2)}`;
    })
    .join('');

/** A short line with the look, on the colour of the ground of the map. */
export function LinePicture({ look, paint }: LinePictureProps) {
  // Wider than this it would fill the picture.
  const widthPx = Math.min(4, look.widthPx);
  const { line, filled, open } = marksOf(
    [
      { latDeg: 0, lonDeg: INSET * DEGREES_PER_PX },
      { latDeg: 0, lonDeg: (WIDTH - INSET) * DEGREES_PER_PX },
    ],
    { fill: 'none', strengthPct: 0, hasPoints: false, ...look, widthPx },
    look.line === 'arrows' ? 0.6 : 0.8,
  );
  const color = paint === null ? PLAIN_COLOR : PAINT_COLORS[paint];
  const edge = edgeOf(paint);
  const dash = DASHES[look.line]?.map((part) => part * widthPx).join(' ');
  const isDouble = look.line === 'double';
  const lines: ReactNode = isDouble ? (
    [-2.5, 2.5].map((aside) => (
      <path key={aside} d={pathOf(line)} transform={`translate(0 ${String(aside)})`} />
    ))
  ) : (
    <path
      d={pathOf(line)}
      strokeDasharray={dash}
      strokeLinecap={look.line === 'dotted' ? 'round' : 'butt'}
    />
  );
  return (
    <svg className={styles['picture']} viewBox={`0 0 ${String(WIDTH)} ${String(HEIGHT)}`}>
      <g fill="none" stroke={edge} strokeWidth={isDouble ? 8 : widthPx + 2} strokeLinecap="round">
        <path d={pathOf(line)} />
        {[...open, ...filled].map((mark) => (
          <path key={pathOf(mark)} d={pathOf(mark)} />
        ))}
      </g>
      <g fill="none" stroke={color} strokeWidth={isDouble ? 1.5 : widthPx}>
        {lines}
        {look.line === 'ticks' && (
          <path
            d={pathOf(line)}
            transform="translate(0 4)"
            strokeWidth={7}
            strokeDasharray="1.5 7"
          />
        )}
        {open.map((mark) => (
          <path key={pathOf(mark)} d={pathOf(mark)} />
        ))}
      </g>
      {filled.map((mark) => (
        <path key={pathOf(mark)} d={pathOf(mark)} fill={color} />
      ))}
    </svg>
  );
}

/** A patch of ground with the fill. */
export function FillPicture({
  fill,
  paint,
}: {
  readonly fill: Fill;
  readonly paint: Paint | null;
}) {
  const color = paint === null ? PLAIN_COLOR : PAINT_COLORS[paint];
  const xs = Array.from({ length: 12 }, (_, i) => (i - 3) * 7);
  return (
    <svg className={styles['picture']} viewBox={`0 0 ${String(WIDTH)} ${String(HEIGHT)}`}>
      {fill === 'even' && <rect width={WIDTH} height={HEIGHT} fill={color} opacity={0.4} />}
      <g stroke={color} strokeWidth={1.5}>
        {(fill === 'stripes' || fill === 'crossed') &&
          xs.map((x) => (
            <path
              key={x}
              d={`M${String(x)} ${String(HEIGHT)}l${String(HEIGHT)} -${String(HEIGHT)}`}
            />
          ))}
        {fill === 'crossed' &&
          xs.map((x) => <path key={x} d={`M${String(x)} 0l${String(HEIGHT)} ${String(HEIGHT)}`} />)}
      </g>
      {fill === 'dots' &&
        [6, 18].flatMap((y) =>
          xs.map((x) => (
            <circle key={`${String(x)} ${String(y)}`} cx={x} cy={y} r={1.6} fill={color} />
          )),
        )}
      <rect
        x={0.75}
        y={0.75}
        width={WIDTH - 1.5}
        height={HEIGHT - 1.5}
        fill="none"
        stroke={color}
        strokeWidth={1.5}
      />
    </svg>
  );
}
