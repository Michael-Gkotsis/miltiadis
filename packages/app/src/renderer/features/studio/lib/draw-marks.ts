/**
 * The marks of a frame, drawn on a canvas or written as SVG.
 *
 * @remarks
 * Owns: `paintMarks`, `marksAsSvg` and `measureText`: the only places that know how a mark is drawn.
 * Does not own: which marks there are (`frame-marks.ts`).
 * Runs in: Electron renderer.
 */
import { svg, type SvgNode } from '@/shared/lib/index.ts';
import type { Mark, Measure } from './frame-marks.ts';

const LINE_PX = 3;
const LINE_COLOR = '#ffffff';
const STRONG = 600;
const PLAIN = 500;

type Context = OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D;

const fontOf = (size: number, isStrong: boolean): string =>
  `${String(isStrong ? STRONG : PLAIN)} ${String(size)}px Inter`;

/** Measures with `context`, whose font it changes. */
export const measureText =
  (context: Context): Measure =>
  (text, size, isStrong) => {
    context.font = fontOf(size, isStrong);
    return context.measureText(text).width;
  };

/** Draws `marks`; `unit` is dots to a unit. */
export function paintMarks(context: Context, marks: readonly Mark[], unit: number): void {
  context.save();
  context.setTransform(unit, 0, 0, unit, 0, 0);
  for (const mark of marks) {
    if (mark.kind === 'box') {
      context.globalAlpha = mark.strength;
      context.fillStyle = mark.color;
      context.fillRect(mark.x, mark.y, mark.width, mark.height);
      context.globalAlpha = 1;
    } else if (mark.kind === 'text') {
      context.font = fontOf(mark.size, mark.isStrong);
      context.textAlign = mark.isMiddle ? 'center' : 'left';
      context.fillStyle = mark.color;
      context.globalAlpha = mark.strength;
      context.fillText(mark.text, mark.x, mark.y);
      context.globalAlpha = 1;
    } else {
      context.beginPath();
      for (const [x, y] of mark.points) context.lineTo(x, y);
      if (mark.kind === 'shape') {
        context.closePath();
        context.fillStyle = LINE_COLOR;
        context.fill();
      } else {
        context.lineWidth = LINE_PX;
        context.strokeStyle = LINE_COLOR;
        context.stroke();
      }
    }
  }
  context.restore();
}

/** `marks` as one group, grown by `scale`. */
export function marksAsSvg(marks: readonly Mark[], scale: number): SvgNode {
  const nodes = marks.map((mark): SvgNode => {
    switch (mark.kind) {
      case 'box': {
        const { x, y, width, height, color, strength } = mark;
        return svg('rect', { x, y, width, height, fill: color, 'fill-opacity': strength });
      }
      case 'text':
        return svg(
          'text',
          {
            x: mark.x,
            y: mark.y,
            fill: mark.color,
            'fill-opacity': mark.strength === 1 ? undefined : mark.strength,
            'font-family': 'Inter, Arial, sans-serif',
            'font-size': mark.size,
            'font-weight': mark.isStrong ? STRONG : PLAIN,
            'text-anchor': mark.isMiddle ? 'middle' : undefined,
            textLength: mark.width,
          },
          { text: mark.text },
        );
      case 'line':
      case 'shape': {
        const points = mark.points.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(' ');
        return mark.kind === 'shape'
          ? svg('polygon', { points, fill: LINE_COLOR })
          : svg('polyline', { points, fill: 'none', stroke: LINE_COLOR, 'stroke-width': LINE_PX });
      }
    }
  });
  return svg('g', { id: 'marks', transform: `scale(${String(scale)})` }, nodes);
}
