import { useEffect, useLayoutEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { formatMeasure } from '@/shared/lib/index.ts';
import { MARGIN, paintSection, type SectionMarks } from '../lib/paint-section.ts';
import { stationAt, type Section } from '../lib/section.ts';
import styles from './terrain-tools.module.css';
import type { Heights } from './use-heights.ts';

interface SectionChartProps {
  readonly section: Section;
  /** How its heights read. */
  readonly heights: Heights;
  /** The names of its ends, or the points of a drawn line; the same object until one is another. */
  readonly along: SectionMarks['along'];
  /** What the chart shows, in words. */
  readonly label: string;
  /** The station that is read, or null. */
  readonly cursor: number | null;
  readonly onCursor: (station: number) => void;
}

const HEIGHT_PX = 150;

/** The ground along the line, painted straight on a canvas; a press or a drag reads a station. */
export function SectionChart({
  section,
  heights,
  along,
  label,
  cursor,
  onCursor,
}: SectionChartProps) {
  const { t, i18n } = useTranslation('terrain-tools');
  const ref = useRef<HTMLCanvasElement>(null);
  const locale = i18n.language;

  const paint = useRef<(() => void) | null>(null);
  // Before the frame is shown, so that the chart follows a dragged line without a frame in between.
  useLayoutEffect(() => {
    paint.current = () => {
      const canvas = ref.current;
      if (canvas === null) return;
      const ratio = window.devicePixelRatio;
      const width = canvas.clientWidth;
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(HEIGHT_PX * ratio);
      const context = canvas.getContext('2d');
      if (context === null) return;
      context.scale(ratio, ratio);
      paintSection(context, { width, height: HEIGHT_PX }, section, cursor, {
        metres: (metres) => t('metres', { value: formatMeasure(locale, metres) }),
        heights,
        along,
      });
    };
    paint.current();
  }, [section, heights, cursor, t, locale, along]);
  useEffect(() => {
    if (ref.current === null) return;
    const watching = new ResizeObserver(() => paint.current?.());
    watching.observe(ref.current);
    return () => {
      watching.disconnect();
    };
  }, []);

  const read = (event: React.PointerEvent<HTMLCanvasElement>): void => {
    const box = event.currentTarget.getBoundingClientRect();
    const width = box.width - MARGIN.left - MARGIN.right;
    onCursor(stationAt(section, (event.clientX - box.left - MARGIN.left) / width));
  };
  return (
    <canvas
      ref={ref}
      role="img"
      aria-label={label}
      className={styles['chart']}
      onPointerMove={read}
      onPointerDown={read}
    />
  );
}
