import type { Place } from '@miltiadis/domain/georef';
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { useTranslation } from 'react-i18next';
import type { PreparedSheet } from '@/shared/api/index.ts';
import { Button, watchSize } from '@/shared/ui/index.ts';
import { tilesOver, zoomFor } from '../lib/view-tiles.ts';
import type { Placing, PlacingState } from '../model/placing.ts';
import styles from './map-sheets.module.css';
import { useSurface } from './use-surface.ts';

/** Where the sheet lies in the window. UNITS: CSS pixels for a pixel of the sheet, and CSS pixels. */
interface Pose {
  readonly scale: number;
  readonly left: number;
  readonly top: number;
}
interface Room {
  readonly width: number;
  readonly height: number;
}

/** What is left free round a sheet that is shown whole. */
const EDGE = 0.96;
const STEP = 1.5;
/** A pixel of the sheet is at most this wide. */
const MOST_SCALE = 8;
const KEY_FAR = 10;

const wholeIn = ({ widthPx, heightPx }: PreparedSheet, { width, height }: Room): Pose => {
  const scale = EDGE * Math.min(width / widthPx, height / heightPx);
  return { scale, left: (width - scale * widthPx) / 2, top: (height - scale * heightPx) / 2 };
};

const ARROWS: Readonly<Record<string, Place>> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

interface HandleProps {
  readonly label: string;
  readonly text: string;
  readonly at: Place;
  readonly pose: Pose;
  readonly state?: 'odd' | 'active' | 'unused' | undefined;
  readonly isCorner?: boolean;
  readonly onFocus?: () => void;
  readonly onMove: (at: Place) => void;
}

/** A place on the sheet that is dragged, or moved a dot of the screen at a time by the arrow keys. */
function Handle(props: HandleProps) {
  const { label, text, at, pose, state, isCorner = false, onFocus, onMove } = props;
  const last = useRef<{ x: number; y: number } | null>(null);
  const moveBy = (dx: number, dy: number): void => {
    onMove([at[0] + dx / pose.scale, at[1] + dy / pose.scale]);
  };
  return (
    <button
      type="button"
      className={styles[isCorner ? 'corner' : 'point']}
      aria-label={label}
      data-state={state}
      style={{ left: pose.left + at[0] * pose.scale, top: pose.top + at[1] * pose.scale }}
      onFocus={onFocus}
      onPointerDown={(event: PointerEvent<HTMLElement>) => {
        if (event.button !== 0) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        last.current = { x: event.clientX, y: event.clientY };
      }}
      onPointerMove={({ clientX, clientY }: PointerEvent) => {
        const before = last.current;
        if (before === null || (before.x === clientX && before.y === clientY)) return;
        last.current = { x: clientX, y: clientY };
        moveBy(clientX - before.x, clientY - before.y);
      }}
      onPointerUp={() => {
        last.current = null;
      }}
      onPointerCancel={() => {
        last.current = null;
      }}
      onKeyDown={(event: KeyboardEvent) => {
        const way = ARROWS[event.key];
        if (way === undefined) return;
        event.preventDefault();
        const step = event.shiftKey ? KEY_FAR : 1;
        moveBy(way[0] * step, way[1] * step);
      }}
    >
      <span aria-hidden="true">{text}</span>
    </button>
  );
}

interface SheetViewProps {
  readonly placing: Placing;
  readonly sheet: PreparedSheet;
  readonly state: PlacingState;
}

/** The sheet with its points, or with the corners of its margin. */
export function SheetView({ placing, sheet, state }: SheetViewProps) {
  const { t } = useTranslation('map-sheets');
  const { points, margin, isCutting, isByFile, active, judged } = state;
  const surface = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState<Room | null>(null);
  /** Null while the whole sheet is shown. */
  const [own, setOwn] = useState<Pose | null>(null);
  useEffect(() => {
    const element = surface.current;
    if (element === null) return undefined;
    return watchSize(element, () => {
      setRoom({ width: element.clientWidth, height: element.clientHeight });
    });
  }, []);
  const whole = room === null ? null : wholeIn(sheet, room);
  const pose = own ?? whole;
  const zoomAt = (factor: number, x: number, y: number): void => {
    setOwn((before) => {
      const from = before ?? whole;
      if (from === null || whole === null) return before;
      const scale = Math.min(MOST_SCALE, Math.max(whole.scale / 2, from.scale * factor));
      const by = scale / from.scale;
      return { scale, left: x - (x - from.left) * by, top: y - (y - from.top) * by };
    });
  };
  const zoomMiddle = (factor: number): void => {
    if (room !== null) zoomAt(factor, room.width / 2, room.height / 2);
  };
  useSurface(surface, {
    onPan(dx, dy) {
      setOwn((before) => {
        const from = before ?? whole;
        return from && { ...from, left: from.left + dx, top: from.top + dy };
      });
    },
    onZoom: zoomAt,
    onPress(x, y) {
      if (pose === null || isCutting || isByFile) return;
      placing.pressSheet([(x - pose.left) / pose.scale, (y - pose.top) / pose.scale]);
    },
  });
  const tiles =
    pose === null || room === null
      ? []
      : tilesOver(sheet, zoomFor(sheet, pose.scale * window.devicePixelRatio), {
          left: -pose.left / pose.scale,
          top: -pose.top / pose.scale,
          right: (room.width - pose.left) / pose.scale,
          bottom: (room.height - pose.top) / pose.scale,
        });
  const px = (at: Place): Place =>
    pose === null ? at : [pose.left + at[0] * pose.scale, pose.top + at[1] * pose.scale];
  return (
    <section className={styles['half']} aria-label={t('place.sheet')}>
      <header className={styles['halfHeader']}>
        <h3>{t('place.sheet')}</h3>
        {!isByFile && <span>{isCutting ? t('place.pressCorners') : t('place.pressSheet')}</span>}
      </header>
      <div className={styles['desk']}>
        <div className={styles['tiles']} aria-hidden="true">
          {pose !== null &&
            tiles.map(({ url, x, y, sizePx }) => (
              <img
                key={url}
                src={url}
                alt=""
                draggable={false}
                style={{
                  left: pose.left + x * pose.scale,
                  top: pose.top + y * pose.scale,
                  width: sizePx * pose.scale,
                  height: sizePx * pose.scale,
                }}
              />
            ))}
          {margin !== null && pose !== null && room !== null && (
            <svg className={styles['cut']}>
              <path
                fillRule="evenodd"
                d={`M0 0H${String(room.width)}V${String(room.height)}H0ZM${margin
                  .map((corner) => px(corner).join(' '))
                  .join('L')}Z`}
              />
            </svg>
          )}
        </div>
        <div
          ref={surface}
          className={styles['surface']}
          role="application"
          tabIndex={0}
          aria-label={t('place.sheetArea')}
          data-pressable={(!isCutting && !isByFile) || undefined}
        />
        {pose !== null &&
          !isByFile &&
          !isCutting &&
          points.map(({ id, at, isUsed }) => (
            <Handle
              key={id}
              label={t('place.point', { id })}
              text={String(id)}
              at={at}
              pose={pose}
              state={
                judged.odd?.id === id
                  ? 'odd'
                  : !isUsed
                    ? 'unused'
                    : active === id
                      ? 'active'
                      : undefined
              }
              onFocus={() => {
                placing.activate(id);
              }}
              onMove={(next) => {
                placing.movePoint(id, next);
              }}
            />
          ))}
        {pose !== null &&
          isCutting &&
          margin?.map((at, i) => (
            <Handle
              // The corners are always four, in the same order.
              key={['a', 'b', 'c', 'd'][i]}
              isCorner
              label={t('place.corner', { id: i + 1 })}
              text=""
              at={at}
              pose={pose}
              onMove={([x, y]) => {
                const corner: Place = [
                  Math.min(Math.max(x, 0), sheet.widthPx),
                  Math.min(Math.max(y, 0), sheet.heightPx),
                ];
                const [a, b, c, d] = margin;
                const next = [a, b, c, d] as [Place, Place, Place, Place];
                next[i] = corner;
                placing.setMargin(next);
              }}
            />
          ))}
        <div className={styles['zoom']}>
          <Button
            label={t('place.in')}
            onPress={() => {
              zoomMiddle(STEP);
            }}
          >
            +
          </Button>
          <Button
            label={t('place.out')}
            onPress={() => {
              zoomMiddle(1 / STEP);
            }}
          >
            −
          </Button>
          <Button
            onPress={() => {
              setOwn(null);
            }}
          >
            {t('place.whole')}
          </Button>
        </div>
      </div>
    </section>
  );
}
