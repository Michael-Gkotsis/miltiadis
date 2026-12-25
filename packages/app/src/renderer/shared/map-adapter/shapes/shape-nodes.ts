/**
 * What the map drew over the ground, as the shapes of an SVG picture (M2 plan 1.11, T104; ADR-0080).
 *
 * @remarks
 * Owns: how a line, an area, a circle, a symbol and a text of a style layer are written in SVG, and how a
 * text is cut into lines.
 * Does not own: which features were drawn and with which values (`drawn-shapes.ts`), the escaping
 * (`shared/lib/svg/`), or the page round the shapes (the callers).
 * Runs in: Electron renderer. It touches no DOM: texts are measured by the caller's function.
 *
 * INVARIANT: only plain attributes and no scripts, as the printed page asks. Ids are used for fills and for
 * texts along lines, and carry the caller's prefix, so that two pictures can stand in one page.
 */
import { svg, type SvgNode } from '../../lib/index.ts';
import { offsetLine, type Spot } from './offset-line.ts';

/** A feature as one layer drew it. UNITS: CSS pixels of the picture. */
export interface DrawnShape {
  readonly layerId: string;
  readonly type: 'line' | 'fill' | 'circle' | 'symbol';
  /** The values of the layer for this feature, by the names of the style. */
  readonly paint: Readonly<Record<string, unknown>>;
  readonly layout: Readonly<Record<string, unknown>>;
  readonly geometry:
    | { readonly type: 'point'; readonly at: Spot }
    | { readonly type: 'line'; readonly line: readonly Spot[] }
    | { readonly type: 'area'; readonly rings: readonly (readonly Spot[])[] };
  /** The id of the thing that it is of, where it has one. */
  readonly thing: string | null;
}

/** A picture that a layer names, as an address of its data. UNITS: CSS pixels. */
export interface ShapePicture {
  readonly href: string;
  readonly width: number;
  readonly height: number;
}

export interface ShapeTools {
  /** Goes before every id. */
  readonly prefix: string;
  /**
   * How much longer dashes and larger patterns are than the style says: MapLibre measures both at the
   * whole zoom below and lets them grow until the next.
   */
  readonly stretch: number;
  /** The width of a text in ems, as the map lays it out. */
  readonly widthOf: (text: string, font: TextFont) => number;
  /** The picture `name`; with a size, its middle grown to it. */
  readonly pictureOf: (
    name: string,
    size?: { readonly width: number; readonly height: number },
  ) => ShapePicture | null;
}

export interface TextFont {
  readonly weight: number;
  readonly isItalic: boolean;
}

/** UNITS: ems. The height of a line, and from its middle to the foot of its letters. */
const LINE_EM = 1.2;
const FOOT_EM = 0.42;
/** The defaults of the style specification. */
const TEXT_PX = 16;
const MAX_WIDTH_EM = 10;
const SPACING_PX = 250;

const numberOf = (value: unknown, otherwise: number): number =>
  typeof value === 'number' ? value : otherwise;
const textOf = (value: unknown): string => {
  if (typeof value === 'string') return value;
  if (typeof value !== 'object' || value === null) return '';
  // SAFETY: MapLibre's formatted text and its colours write themselves out.
  return (value as { toString(): string }).toString();
};

/** A colour of the map as SVG 1.1 takes one: opaque, and its strength apart. */
function inkOf(value: unknown): { readonly color: string; readonly strength: number } {
  const text = textOf(value);
  const [r, g, b, a = '1'] = /^rgba?\(([^)]+)\)$/.exec(text)?.[1]?.split(',') ?? [];
  if (r === undefined || g === undefined || b === undefined) {
    return { color: text === '' ? '#000000' : text, strength: 1 };
  }
  const color = [r, g, b].map((part) => Number(part).toString(16).padStart(2, '0')).join('');
  return { color: `#${color}`, strength: Number(a) };
}

const px = (value: number): string => String(Math.round(value * 100) / 100);

/** UNITS: CSS pixels. A track has many points that lie nearer together than this, which nobody sees. */
const LEAST_STEP_PX = 0.1;

/** `spots` without those that lie on the one before; the first and the last stay. */
function apart(spots: readonly Spot[]): readonly Spot[] {
  let kept: Spot | null = null;
  return spots.filter((spot, i) => {
    const isNear =
      kept !== null && Math.hypot(spot[0] - kept[0], spot[1] - kept[1]) < LEAST_STEP_PX;
    if (isNear && i < spots.length - 1) return false;
    kept = spot;
    return true;
  });
}

function pathOf(lines: readonly (readonly Spot[])[], isArea: boolean): string {
  return lines
    .map((line) => {
      const first = line[0];
      const last = line.at(-1);
      const isClosed =
        line.length > 2 && first !== undefined && first[0] === last?.[0] && first[1] === last[1];
      const spots = isClosed ? line.slice(0, -1) : line;
      const written = apart(spots)
        .map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${px(x)} ${px(y)}`)
        .join('');
      return `${written}${isClosed || isArea ? 'Z' : ''}`;
    })
    .join('');
}

const linesOf = ({ geometry }: DrawnShape): readonly (readonly Spot[])[] => {
  if (geometry.type === 'area') return geometry.rings;
  return geometry.type === 'line' ? [geometry.line] : [];
};

/** MapLibre blends dashes and patterns from one zoom to the next: `to` is what they become. */
const settled = (value: unknown): unknown =>
  typeof value === 'object' && value !== null && 'to' in value ? value.to : value;

function lineNodes(shape: DrawnShape, { stretch }: ShapeTools): readonly SvgNode[] {
  const { paint, layout, thing } = shape;
  const width = numberOf(paint['line-width'], 1);
  if (width <= 0) return [];
  const { color, strength } = inkOf(paint['line-color']);
  const gap = numberOf(paint['line-gap-width'], 0);
  const offset = numberOf(paint['line-offset'], 0);
  const join = textOf(layout['line-join']) || 'miter';
  const dashes = settled(paint['line-dasharray']);
  const all = {
    fill: 'none',
    stroke: color,
    'stroke-opacity': strength * numberOf(paint['line-opacity'], 1),
    'stroke-width': width,
    'stroke-linecap': textOf(layout['line-cap']) || 'butt',
    'stroke-linejoin': join,
    'stroke-dasharray': Array.isArray(dashes)
      ? dashes.map((dash) => px(numberOf(dash, 0) * width * stretch)).join(' ')
      : undefined,
    'data-thing': thing ?? undefined,
  };
  // A line with a gap is two lines, one on each side of it.
  const sides = gap > 0 ? [offset - (gap + width) / 2, offset + (gap + width) / 2] : [offset];
  return sides.map((by) =>
    svg('path', {
      d: pathOf(
        linesOf(shape).map((line) => offsetLine(line, by, join === 'round')),
        false,
      ),
      ...all,
    }),
  );
}

const nameOf = (written: unknown): string => {
  const value = settled(written);
  if (typeof value === 'object' && value !== null && 'name' in value) return textOf(value.name);
  return textOf(value);
};

const patternId = (prefix: string, name: string): string =>
  `${prefix}${name.replaceAll(/[^\w-]/g, '-')}`;

function fillNode(shape: DrawnShape, { prefix }: ShapeTools): SvgNode {
  const { paint, thing } = shape;
  const pattern = nameOf(paint['fill-pattern']);
  const { color, strength } = inkOf(paint['fill-color']);
  return svg('path', {
    d: pathOf(linesOf(shape), true),
    fill: pattern === '' ? color : `url(#${patternId(prefix, pattern)})`,
    'fill-rule': 'evenodd',
    'fill-opacity': (pattern === '' ? strength : 1) * numberOf(paint['fill-opacity'], 1),
    'data-thing': thing ?? undefined,
  });
}

function circleNode({ paint, geometry, thing }: DrawnShape): SvgNode | null {
  if (geometry.type !== 'point') return null;
  const [cx, cy] = geometry.at;
  const fill = inkOf(paint['circle-color']);
  const edge = inkOf(paint['circle-stroke-color']);
  const width = numberOf(paint['circle-stroke-width'], 0);
  return svg('circle', {
    cx,
    cy,
    // MapLibre draws the edge outside the radius, SVG on it.
    r: numberOf(paint['circle-radius'], 5) + width / 2,
    fill: fill.color,
    'fill-opacity': fill.strength * numberOf(paint['circle-opacity'], 1),
    stroke: width > 0 ? edge.color : undefined,
    'stroke-width': width > 0 ? width : undefined,
    'stroke-opacity':
      width > 0 ? edge.strength * numberOf(paint['circle-stroke-opacity'], 1) : undefined,
    'data-thing': thing ?? undefined,
  });
}

/** `text` in lines of at most `widthEm`, cut between words and where it says so. */
export function linesIn(
  text: string,
  widthEm: number,
  widthOf: (text: string) => number,
): string[] {
  return text.split('\n').flatMap((paragraph) => {
    const lines: string[] = [];
    for (const word of paragraph.split(' ')) {
      const last = lines.at(-1);
      if (last !== undefined && widthOf(`${last} ${word}`) <= widthEm) {
        lines[lines.length - 1] = `${last} ${word}`;
      } else lines.push(word);
    }
    return lines;
  });
}

function fontOf(value: unknown): TextFont {
  const name = Array.isArray(value) ? textOf(value[0]) : '';
  const weight = name.includes('Bold') ? 700 : name.includes('Medium') || name === '' ? 500 : 400;
  return { weight, isItalic: name.includes('Italic') };
}

/** Points along `line` that are `spacing` apart, or its middle where it is shorter or `spacing` is null. */
function spacedAlong(line: readonly Spot[], spacing: number | null): readonly number[] {
  const length = line.slice(1).reduce((sum, [x, y], i) => {
    const [fromX, fromY] = line[i] ?? [x, y];
    return sum + Math.hypot(x - fromX, y - fromY);
  }, 0);
  if (spacing === null) return [length / 2];
  const count = Math.max(1, Math.floor(length / spacing));
  return Array.from({ length: count }, (_, i) => length / 2 + (i - (count - 1) / 2) * spacing);
}

function symbolNodes(shape: DrawnShape, tools: ShapeTools, n: number): readonly SvgNode[] {
  const { paint, layout, geometry, thing } = shape;
  const { prefix, widthOf, pictureOf } = tools;
  const size = numberOf(layout['text-size'], TEXT_PX);
  const font = fontOf(layout['text-font']);
  const measured = (text: string): number => widthOf(text, font);
  const lines = linesIn(
    textOf(layout['text-field']),
    numberOf(layout['text-max-width'], MAX_WIDTH_EM),
    measured,
  );
  const hasText = lines.some((line) => line !== '');
  const [offsetX = 0, offsetY = 0] = Array.isArray(layout['text-offset'])
    ? layout['text-offset'].map((each) => numberOf(each, 0))
    : [];
  const ink = inkOf(paint['text-color']);
  const halo = inkOf(paint['text-halo-color']);
  const haloPx = numberOf(paint['text-halo-width'], 0);
  const opacity = numberOf(paint['text-opacity'], 1);
  const look = {
    fill: ink.color,
    'fill-opacity': ink.strength * opacity,
    ...(haloPx > 0
      ? {
          stroke: halo.color,
          'stroke-width': 2 * haloPx,
          'stroke-opacity': halo.strength * opacity,
          'stroke-linejoin': 'round',
          'paint-order': 'stroke',
        }
      : {}),
    'font-family': 'Inter, Arial, sans-serif',
    'font-size': size,
    'font-weight': font.weight,
    'font-style': font.isItalic ? 'italic' : undefined,
  };

  if (geometry.type === 'line') {
    if (!hasText) return [];
    const [first, last] = [geometry.line[0], geometry.line.at(-1)];
    // Read from left to right; the text stays on the same side of the line, as on the map.
    const isBack = first !== undefined && last !== undefined && last[0] < first[0];
    const along = isBack ? geometry.line.toReversed() : geometry.line;
    const id = `${prefix}${shape.layerId}-${String(n)}`;
    const isRepeated = textOf(layout['symbol-placement']) === 'line';
    const spacing = isRepeated ? numberOf(layout['symbol-spacing'], SPACING_PX) : null;
    return [
      svg('path', { id, d: pathOf([along], false), fill: 'none' }),
      ...spacedAlong(along, spacing).map((at) =>
        svg(
          'text',
          {
            ...look,
            'text-anchor': 'middle',
            dy: ((isBack ? -offsetY : offsetY) + FOOT_EM) * size,
          },
          svg('textPath', { href: `#${id}`, startOffset: at }, { text: lines.join(' ') }),
        ),
      ),
    ];
  }
  if (geometry.type !== 'point') return [];

  const anchor = textOf(layout['text-anchor']) || 'center';
  const widthEm = Math.max(0, ...lines.map(measured));
  const heightEm = lines.length * LINE_EM;
  const left =
    offsetX - (anchor.includes('left') ? 0 : anchor.includes('right') ? 1 : 0.5) * widthEm;
  const top =
    offsetY - (anchor.includes('top') ? 0 : anchor.includes('bottom') ? 1 : 0.5) * heightEm;
  const justify = textOf(layout['text-justify']) || 'center';
  const side =
    justify !== 'auto'
      ? justify
      : anchor.includes('left')
        ? 'left'
        : anchor.includes('right')
          ? 'right'
          : 'center';
  const x =
    left + { left: 0, center: 0.5, right: 1 }[side as 'left' | 'center' | 'right'] * widthEm;

  const nodes: SvgNode[] = [];
  const icon = nameOf(layout['icon-image']);
  if (icon !== '') {
    let box = { x: 0, y: 0, width: 0, height: 0 };
    let picture: ShapePicture | null = null;
    if (textOf(layout['icon-text-fit']) === 'both') {
      const padding = layout['icon-text-fit-padding'];
      const [up = 0, right = 0, down = 0, before = 0] = Array.isArray(padding)
        ? padding.map((each) => numberOf(each, 0))
        : [];
      box = {
        x: left * size - before,
        y: top * size - up,
        width: widthEm * size + before + right,
        height: heightEm * size + up + down,
      };
      picture = pictureOf(icon, box);
    } else {
      picture = pictureOf(icon);
      const scale = numberOf(layout['icon-size'], 1);
      const [width, height] = [(picture?.width ?? 0) * scale, (picture?.height ?? 0) * scale];
      box = { x: -width / 2, y: -height / 2, width, height };
    }
    if (picture !== null) {
      const iconOpacity = numberOf(paint['icon-opacity'], 1);
      nodes.push(svg('image', { href: picture.href, ...box, opacity: iconOpacity }));
    }
  }
  if (hasText) {
    nodes.push(
      svg(
        'text',
        {
          ...look,
          'text-anchor': { left: 'start', center: 'middle', right: 'end' }[side as 'left'],
        },
        lines.map((text, i) =>
          svg('tspan', { x: x * size, y: (top + (i + 0.5) * LINE_EM + FOOT_EM) * size }, { text }),
        ),
      ),
    );
  }
  const turn = numberOf(layout['text-rotate'], 0);
  const at = `translate(${px(geometry.at[0])} ${px(geometry.at[1])})`;
  const transform = turn === 0 ? at : `${at} rotate(${px(turn)})`;
  return [svg('g', { transform, 'data-thing': thing ?? undefined }, nodes)];
}

/** `shapes`, from the lowest, as nodes in the order in which they are drawn: a group for each layer. */
export function shapeNodes(shapes: readonly DrawnShape[], tools: ShapeTools): readonly SvgNode[] {
  const groups = new Map<string, SvgNode[]>();
  const patterns = new Set<string>();
  for (const [n, shape] of shapes.entries()) {
    let group = groups.get(shape.layerId);
    if (group === undefined) groups.set(shape.layerId, (group = []));
    if (shape.type === 'line') group.push(...lineNodes(shape, tools));
    else if (shape.type === 'fill') {
      group.push(fillNode(shape, tools));
      patterns.add(nameOf(shape.paint['fill-pattern']));
    } else if (shape.type === 'circle') {
      const circle = circleNode(shape);
      if (circle !== null) group.push(circle);
    } else group.push(...symbolNodes(shape, tools, n));
  }
  patterns.delete('');
  const defined = [...patterns].flatMap((name) => {
    const picture = tools.pictureOf(name);
    if (picture === null) return [];
    const { href } = picture;
    const [width, height] = [picture.width * tools.stretch, picture.height * tools.stretch];
    const id = patternId(tools.prefix, name);
    return [
      svg(
        'pattern',
        { id, width, height, patternUnits: 'userSpaceOnUse' },
        svg('image', { href, width, height }),
      ),
    ];
  });
  return [
    ...(defined.length === 0 ? [] : [svg('defs', {}, defined)]),
    ...[...groups].map(([layerId, nodes]) => svg('g', { id: `${tools.prefix}${layerId}` }, nodes)),
  ];
}
