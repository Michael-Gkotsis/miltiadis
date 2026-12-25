import { useRef, type PointerEvent } from 'react';
import styles from './split-edge.module.css';

export interface SplitEdgeProps {
  /** `beside` moves to the left and right, `below` up and down: what lies under it then grows upwards. */
  readonly part?: 'beside' | 'below';
  /** The accessible name: what the edge makes larger. */
  readonly label: string;
  /** The size that the edge changes, as it is now, and its bounds, in CSS pixels. */
  readonly sizePx: number;
  readonly minPx: number;
  readonly maxPx: number;
  /** Each step of a drag or of the arrow keys; it may lie outside the bounds. */
  readonly onChange: (sizePx: number) => void;
  /** A double press. */
  readonly onReset: () => void;
}

const KEY_STEP_PX = 20;

/** The edge between two parts of the window: dragged, or moved by the arrow keys. */
export function SplitEdge(props: SplitEdgeProps) {
  const { part = 'beside', label, sizePx, minPx, maxPx, onChange, onReset } = props;
  const [less, more] = part === 'beside' ? ['ArrowLeft', 'ArrowRight'] : ['ArrowDown', 'ArrowUp'];
  const placeOf = ({ clientX, clientY }: PointerEvent): number =>
    part === 'beside' ? clientX : -clientY;
  /** Where the pointer was taken up, and the size then. */
  const from = useRef<{ readonly at: number; readonly sizePx: number } | null>(null);
  const end = (): void => {
    from.current = null;
  };
  return (
    <div
      role="separator"
      tabIndex={0}
      aria-label={label}
      aria-orientation={part === 'beside' ? 'vertical' : 'horizontal'}
      aria-valuenow={Math.round(sizePx)}
      aria-valuemin={minPx}
      aria-valuemax={Math.round(maxPx)}
      className={styles[part]}
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        from.current = { at: placeOf(event), sizePx };
      }}
      onPointerMove={(event) => {
        const start = from.current;
        if (start !== null) onChange(start.sizePx + placeOf(event) - start.at);
      }}
      onPointerUp={end}
      onPointerCancel={end}
      onDoubleClick={onReset}
      onKeyDown={({ key }) => {
        // From nothing it opens at its least size, and there is no less of nothing.
        if (key === less && sizePx > 0) onChange(Math.max(minPx, sizePx - KEY_STEP_PX));
        if (key === more) onChange(Math.max(minPx, sizePx + KEY_STEP_PX));
      }}
    />
  );
}
