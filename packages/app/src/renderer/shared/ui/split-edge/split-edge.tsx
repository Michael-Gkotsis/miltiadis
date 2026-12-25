import { useRef } from 'react';
import styles from './split-edge.module.css';

export interface SplitEdgeProps {
  /** The accessible name: what the edge makes wider. */
  readonly label: string;
  /** The width of what lies before the edge now, and its bounds, in CSS pixels. */
  readonly widthPx: number;
  readonly minPx: number;
  readonly maxPx: number;
  /** Each step of a drag or of the arrow keys; it may lie outside the bounds. */
  readonly onChange: (widthPx: number) => void;
  /** A double press. */
  readonly onReset: () => void;
}

const KEY_STEP_PX = 20;

/** The edge between two parts that stand side by side: dragged, or moved by the arrow keys. */
export function SplitEdge(props: SplitEdgeProps) {
  const { label, widthPx, minPx, maxPx, onChange, onReset } = props;
  /** Where the pointer was taken up, and the width then. */
  const from = useRef<{ readonly x: number; readonly widthPx: number } | null>(null);
  const end = (): void => {
    from.current = null;
  };
  return (
    <div
      role="separator"
      tabIndex={0}
      aria-label={label}
      aria-orientation="vertical"
      aria-valuenow={Math.round(widthPx)}
      aria-valuemin={minPx}
      aria-valuemax={Math.round(maxPx)}
      className={styles['edge']}
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        from.current = { x: event.clientX, widthPx };
      }}
      onPointerMove={(event) => {
        const start = from.current;
        if (start !== null) onChange(start.widthPx + event.clientX - start.x);
      }}
      onPointerUp={end}
      onPointerCancel={end}
      onDoubleClick={onReset}
      onKeyDown={({ key }) => {
        if (key === 'ArrowLeft') onChange(Math.max(minPx, widthPx - KEY_STEP_PX));
        if (key === 'ArrowRight') onChange(widthPx + KEY_STEP_PX);
      }}
    />
  );
}
