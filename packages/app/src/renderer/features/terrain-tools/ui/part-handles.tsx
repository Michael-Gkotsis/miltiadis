import { useTranslation } from 'react-i18next';
import { MARGIN, type SectionLayout } from '../lib/section-layout.ts';
import { distanceMmAt, type Section } from '../lib/section.ts';
import styles from './terrain-tools.module.css';
import { useMetres } from './use-metres.ts';

interface PartHandlesProps {
  readonly section: Section;
  readonly layout: SectionLayout;
  /** Parts of the length, 0 to 1, the first one first. */
  readonly part: readonly [number, number];
  readonly onPart: (part: readonly [number, number]) => void;
}

/** One press of an arrow key moves an end by this many parts of the length, or by one station if that is more. */
const STEPS = 200;
const FAST = 10;

/** The two ends of the chosen part, over the chart: dragged by mouse or finger, moved by the arrow keys. */
export function PartHandles({ section, layout, part, onPart }: PartHandlesProps) {
  const { t } = useTranslation('terrain-tools');
  const metres = useMetres();
  const last = section.groundMm.length - 1;
  const least = 1 / last;
  /** An end keeps to its side of the other one. */
  const moveTo = (end: 0 | 1, at: number): void => {
    const [from, to] = part;
    if (end === 0) onPart([Math.max(0, Math.min(at, to - least)), to]);
    else onPart([from, Math.min(1, Math.max(at, from + least))]);
  };
  const step = Math.max(1, Math.round(last / STEPS)) / last;
  return ([0, 1] as const).map((end) => {
    const at = part[end];
    const byKey = (event: React.KeyboardEvent): number | null => {
      const by = step * (event.shiftKey ? FAST : 1);
      switch (event.key) {
        case 'ArrowLeft':
        case 'ArrowDown':
          return at - by;
        case 'ArrowRight':
        case 'ArrowUp':
          return at + by;
        case 'Home':
          return 0;
        case 'End':
          return 1;
        default:
          return null;
      }
    };
    return (
      <div
        key={end}
        role="slider"
        tabIndex={0}
        aria-label={end === 0 ? t('part.start') : t('part.end')}
        aria-valuemin={0}
        aria-valuemax={last}
        aria-valuenow={Math.round(at * last)}
        aria-valuetext={metres(distanceMmAt(section, at * last))}
        className={styles['partHandle']}
        data-end={end}
        // On whole pixels: at a part of one, its 44 pixels are measured as a hair less.
        style={{ left: Math.round(layout.x(at)), top: MARGIN.top }}
        onKeyDown={(event) => {
          const to = byKey(event);
          if (to === null) return;
          // The map moves by the same keys.
          event.preventDefault();
          event.stopPropagation();
          moveTo(end, to);
        }}
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerMove={(event) => {
          const handle = event.currentTarget;
          if (!handle.hasPointerCapture(event.pointerId)) return;
          const box = handle.parentElement?.getBoundingClientRect();
          if (box !== undefined) moveTo(end, layout.partAt(event.clientX - box.left));
        }}
      />
    );
  });
}
