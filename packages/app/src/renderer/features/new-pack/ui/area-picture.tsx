import { packFrameOf } from '@miltiadis/domain';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { gridRing } from '@/entities/terrain-pack/index.ts';
import type { AreaCut } from '@/shared/api/index.ts';
import { CORNERS, pulled, VIEW_RATIO, type Box, type Corner } from '../model/area.ts';
import { finestOf, type Picture, type UsableFile } from '../model/files.ts';
import styles from './new-pack.module.css';

/** The units of the drawing: about the CSS pixels it is shown at. */
const WIDTH = 560;
const HEIGHT = WIDTH / VIEW_RATIO;
const VIEW_BOX = `0 0 ${String(WIDTH)} ${String(HEIGHT)}`;
/** The radius of the part of a corner that takes a finger: over 44 px across at the least width. */
const REACH = 26;
const HANDLE = 8;
/** The least side of a pack in the drawing that has room for its number. */
const NUMBER_ROOM = 24;
/** How many steps of an arrow key cross the picture; with Shift ten at once. */
const KEY_STEPS = 200;

/** How far a file or a pack reaches. */
export interface Reach {
  readonly id: number;
  readonly box: Box;
  /** Drawn as the one that counts most. */
  readonly isFinest: boolean;
}

/** How far each of `files` reaches; those with the finest heights count most. */
export function reachOf(files: readonly UsableFile[]): Reach[] {
  const finest = new Set(finestOf(files).map(({ id }) => id));
  return files.map(({ id, box }) => ({ id, box, isFinest: finest.has(id) }));
}

interface FilesPictureProps {
  readonly view: Box;
  readonly picture: Picture | null;
  readonly files: readonly Reach[];
  /** What the picture is, for a screen reader; the heights of files when left out. */
  readonly label?: string;
  /** What is drawn over the files, in the units of the drawing. */
  readonly children?: ReactNode;
}

/** A box in the units of the drawing. */
function rectOf([west, south, east, north]: Box, view: Box) {
  const [left, bottom, right, top] = view;
  const across = WIDTH / (right - left);
  const down = HEIGHT / (top - bottom);
  return {
    x: (west - left) * across,
    y: (top - north) * down,
    width: (east - west) * across,
    height: (north - south) * down,
  };
}

const STEPS: Readonly<Record<string, readonly [number, number]>> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, 1],
  ArrowDown: [0, -1],
};

/** The heights of the files from above, and how far each file reaches. */
export function FilesPicture(props: FilesPictureProps) {
  const { view, picture, files, children } = props;
  const { t } = useTranslation('new-pack');
  const label = props.label ?? t('area.picture');
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const context = canvas.current?.getContext('2d');
    if (canvas.current === null || context === null || context === undefined) return;
    if (picture === null) {
      context.clearRect(0, 0, canvas.current.width, canvas.current.height);
      return;
    }
    const { width, height, rgba } = picture;
    canvas.current.width = width;
    canvas.current.height = height;
    context.putImageData(new ImageData(new Uint8ClampedArray(rgba), width, height), 0, 0);
  }, [picture]);

  return (
    <div className={styles['picture']}>
      <canvas ref={canvas} className={styles['ground']} role="img" aria-label={label} />
      <svg className={styles['drawing']} viewBox={VIEW_BOX} aria-hidden="true">
        {files.map((file) => (
          <rect
            key={file.id}
            {...rectOf(file.box, view)}
            className={file.isFinest ? styles['finest'] : styles['reach']}
          />
        ))}
      </svg>
      {children}
    </div>
  );
}

interface AreaPictureProps extends Omit<FilesPictureProps, 'children'> {
  /** The packs that the area is cut into, in the order of their numbers; none for one pack. */
  readonly packs?: AreaCut['frames'];
  readonly area: Box;
  readonly onArea: (area: Box, isDone: boolean) => void;
}

/** The packs of a large area with their numbers. A side of a pack is bent in degrees, so each is drawn as a ring. */
function Cuts({ packs, view }: { readonly packs: AreaCut['frames']; readonly view: Box }) {
  const rings = useMemo(
    () =>
      packs.map((frame) =>
        gridRing(packFrameOf({ frame }), {
          westMm: 0,
          southMm: 0,
          eastMm: frame.widthM * 1000,
          northMm: frame.heightM * 1000,
        }),
      ),
    [packs],
  );
  return rings.map((ring, i) => {
    const points = ring.map(([lon, lat]) => {
      const { x, y } = rectOf([lon, lat, lon, lat], view);
      return { x, y };
    });
    const [xs, ys] = [points.map(({ x }) => x), points.map(({ y }) => y)];
    const [left, right, top, foot] = [
      Math.min(...xs),
      Math.max(...xs),
      Math.min(...ys),
      Math.max(...ys),
    ];
    const line = points.map(({ x, y }) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
    return (
      <g key={line}>
        <polygon points={line} className={styles['cutHalo']} />
        <polygon points={line} className={styles['cut']} />
        {Math.min(right - left, foot - top) >= NUMBER_ROOM && (
          <text x={(left + right) / 2} y={(top + foot) / 2} className={styles['cutNumber']}>
            {i + 1}
          </text>
        )}
      </g>
    );
  });
}

/** The files from above with the frame of the pack, whose corners can be moved. */
export function AreaPicture({ area, onArea, packs = [], ...shown }: AreaPictureProps) {
  const { view } = shown;
  const { t } = useTranslation('new-pack');
  const drawing = useRef<SVGSVGElement>(null);
  const [held, setHeld] = useState<Corner | null>(null);

  const labels: Readonly<Record<Corner, string>> = {
    'north-west': t('area.corner.northWest'),
    'north-east': t('area.corner.northEast'),
    'south-east': t('area.corner.southEast'),
    'south-west': t('area.corner.southWest'),
  };
  const [left, bottom, right, top] = view;

  /** The area with the corner under the pointer. */
  const under = (corner: Corner, event: React.PointerEvent): Box => {
    const box = drawing.current?.getBoundingClientRect();
    if (box === undefined) return area;
    const lon = left + ((event.clientX - box.left) / box.width) * (right - left);
    const lat = top - ((event.clientY - box.top) / box.height) * (top - bottom);
    return pulled(area, corner, lon, lat, view);
  };

  const frame = rectOf(area, view);
  const places = CORNERS.map((corner) => ({
    corner,
    x: frame.x + (corner.endsWith('west') ? 0 : frame.width),
    y: frame.y + (corner.startsWith('north') ? 0 : frame.height),
  }));
  /** The corner next to the pointer: on a small frame the reaches of two corners overlap. */
  const nearest = (event: React.PointerEvent): Corner | null => {
    const box = drawing.current?.getBoundingClientRect();
    if (box === undefined) return null;
    const x = ((event.clientX - box.left) / box.width) * WIDTH;
    const y = ((event.clientY - box.top) / box.height) * HEIGHT;
    let found: Corner | null = null;
    let least = REACH;
    for (const place of places) {
      const distance = Math.hypot(place.x - x, place.y - y);
      if (distance <= least) [found, least] = [place.corner, distance];
    }
    return found;
  };
  return (
    <FilesPicture {...shown}>
      <svg
        ref={drawing}
        className={styles['drawing']}
        viewBox={VIEW_BOX}
        onPointerDown={(event) => {
          const corner = nearest(event);
          if (corner === null) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          setHeld(corner);
        }}
        onPointerMove={(event) => {
          if (held !== null) onArea(under(held, event), false);
        }}
        onPointerUp={(event) => {
          if (held === null) return;
          setHeld(null);
          onArea(under(held, event), true);
        }}
        onPointerCancel={() => {
          if (held === null) return;
          setHeld(null);
          onArea(area, true);
        }}
      >
        <Cuts packs={packs} view={view} />
        <rect {...frame} className={styles['frame']} />
        {places.map(({ corner, x, y }) => {
          return (
            <g
              key={corner}
              role="button"
              tabIndex={0}
              aria-label={labels[corner]}
              className={styles['corner']}
              onKeyDown={(event) => {
                const step = STEPS[event.key];
                if (step === undefined) return;
                event.preventDefault();
                const by = ((right - left) / KEY_STEPS) * (event.shiftKey ? 10 : 1);
                const lon = area[corner.endsWith('west') ? 0 : 2] + step[0] * by;
                const lat = area[corner.startsWith('south') ? 1 : 3] + step[1] * by;
                onArea(pulled(area, corner, lon, lat, view), true);
              }}
            >
              <circle cx={x} cy={y} r={REACH} className={styles['touch']} />
              <circle cx={x} cy={y} r={HANDLE} className={styles['handle']} />
            </g>
          );
        })}
      </svg>
    </FilesPicture>
  );
}
