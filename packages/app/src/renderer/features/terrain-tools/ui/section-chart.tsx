import type { Settings } from '@miltiadis/domain';
import { useEffect, useLayoutEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import { lookSettingOf } from '@/shared/config/index.ts';
import { colorsOf } from '@/shared/ui/index.ts';
import { paintSection, type SectionMarks } from '../lib/paint-section.ts';
import { layoutOf, type SectionLayout } from '../lib/section-layout.ts';
import type { Section } from '../lib/section.ts';
import { PartHandles } from './part-handles.tsx';
import styles from './terrain-tools.module.css';

interface SectionChartProps {
  readonly settings: Settings;
  readonly section: Section;
  /** The same object until something in it is another. */
  readonly marks: Omit<SectionMarks, 'cursor'>;
  /** What the chart shows, in words. */
  readonly label: string;
  /** The station that is read, or null. */
  readonly cursor: number | null;
  readonly isTrueScale: boolean;
  /** Width of the chart; 0 until it is on the screen. UNITS: CSS pixels. */
  readonly width: number;
  readonly onWidth: (width: number) => void;
  /** Parts of the length, 0 to 1. */
  readonly onRead: (part: number) => void;
  /** Left out where no part can be chosen. */
  readonly onPart?: (part: readonly [number, number]) => void;
  /** A press, not a move, on a part of the length. */
  readonly onPress?: (part: number) => void;
}

export const CHART_HEIGHT = 184;
/** A press that moves less than this reads a place and chooses no part. */
const DRAG_PX = 5;

/**
 * The ground along the line, painted straight on a canvas. A press or a drag reads a place; with the mouse
 * a drag also chooses the part that it runs over.
 */
export function SectionChart(props: SectionChartProps) {
  const {
    settings,
    section,
    marks,
    label,
    cursor,
    isTrueScale,
    width,
    onWidth,
    onRead,
    onPart,
    onPress,
  } = props;
  const { store: looks } = lookSettingOf(settings);
  const { look } = useSyncExternalStore(looks.subscribe, looks.getState);
  const ref = useRef<HTMLCanvasElement>(null);
  const layout = useMemo(
    () => layoutOf(section, { width, height: CHART_HEIGHT }, isTrueScale),
    [section, width, isTrueScale],
  );
  // Where the mouse went down, until it is up again.
  const pressed = useRef<number | null>(null);

  // Before the frame is shown, so that the chart follows a dragged line without a frame in between.
  useLayoutEffect(() => {
    const canvas = ref.current;
    const context = canvas?.getContext('2d') ?? null;
    if (canvas === null || context === null) return;
    const ratio = window.devicePixelRatio;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(CHART_HEIGHT * ratio);
    context.scale(ratio, ratio);
    if (layout !== null)
      paintSection(context, layout, section, { ...marks, cursor }, colorsOf(look));
  }, [layout, section, marks, cursor, width, look]);
  useEffect(() => {
    const canvas = ref.current;
    if (canvas === null) return;
    let frame = 0;
    const watching = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      // In the next frame: a new layout inside this call would make Chromium report a loop.
      frame = requestAnimationFrame(() => {
        onWidth(canvas.clientWidth);
      });
    });
    watching.observe(canvas);
    return () => {
      cancelAnimationFrame(frame);
      watching.disconnect();
    };
  }, [onWidth]);

  const partOf = (event: React.PointerEvent, { partAt }: SectionLayout): number =>
    partAt(event.clientX - (ref.current?.getBoundingClientRect().left ?? 0));
  const up = (): void => {
    pressed.current = null;
  };
  return (
    <div className={styles['chartBox']}>
      <canvas
        ref={ref}
        role="img"
        aria-label={label}
        className={styles['chart']}
        onPointerDown={(event) => {
          if (layout === null) return;
          onRead(partOf(event, layout));
          if (onPart === undefined || event.pointerType === 'touch' || event.button !== 0) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          pressed.current = event.clientX;
        }}
        onPointerMove={(event) => {
          if (layout === null) return;
          const at = partOf(event, layout);
          onRead(at);
          const start = pressed.current;
          if (onPart === undefined || start === null || Math.abs(event.clientX - start) < DRAG_PX)
            return;
          const from = layout.partAt(start - event.currentTarget.getBoundingClientRect().left);
          onPart(from < at ? [from, at] : [at, from]);
        }}
        onPointerUp={up}
        onPointerCancel={up}
        onClick={(event) => {
          if (layout === null || onPress === undefined) return;
          const { left } = event.currentTarget.getBoundingClientRect();
          onPress(layout.partAt(event.clientX - left));
        }}
      />
      {onPart !== undefined && marks.part !== null && layout !== null && (
        <PartHandles section={section} layout={layout} part={marks.part} onPart={onPart} />
      )}
    </div>
  );
}
