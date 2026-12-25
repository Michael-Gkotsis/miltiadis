import type { PrintSettings, ReferenceSystemId } from '@miltiadis/domain';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { SvgNode } from '@/shared/lib/index.ts';
import type { MapAdapter } from '@/shared/map-adapter/index.ts';
import { groundBox, pageIn, roomGround, type Box, type Size } from '../lib/preview-fit.ts';
import type { PrintPlan } from '../lib/print-plan.ts';
import { groundView } from '../lib/sheet-picture.ts';
import type { PrintSession } from '../model/print-session.ts';
import styles from './print-window.module.css';
import { useDrag } from './use-drag.ts';
import { usePagePreview } from './use-page-preview.ts';
import { useRoom } from './use-room.ts';

const UM_PER_INCH = 25_400;

interface MapUnderProps {
  readonly session: PrintSession;
  readonly map: MapAdapter;
  readonly plan: PrintPlan;
  readonly ground: PrintPlan['ground'];
  readonly box: Box;
  readonly isHidden: boolean;
}

/** The map of the window, borrowed for as long as the print window is open, turned to grid north. */
function MapUnder({ session, map, plan, ground, box, isHidden }: MapUnderProps) {
  const place = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (place.current === null) return undefined;
    const before = map.camera.pose();
    const giveBack = map.mount(place.current);
    return () => {
      giveBack();
      const back = session.givesBack();
      if (back === 'view') map.camera.jumpTo(before);
      else if (back === 'relief') map.relief.set(before.relief);
      // It lost the focus with its place, and the keys of the map with that.
      map.focus();
    };
  }, [session, map]);
  const { left, top, width, height } = box;
  useEffect(() => {
    map.camera.jumpTo(groundView(plan.grid, ground, width));
  }, [map, plan, ground, width]);
  return (
    <div
      ref={place}
      inert
      className={`${styles['map'] ?? ''} ${isHidden ? (styles['hidden'] ?? '') : ''}`}
      style={{ left, top, width, height }}
    />
  );
}

/** A page as main will lay it out. Its markup is made by `svg` alone, which escapes every text. */
function Page({ svg }: { readonly svg: SvgNode }) {
  const place = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const read = new DOMParser().parseFromString(svg, 'image/svg+xml');
    place.current?.replaceChildren(document.importNode(read.documentElement, true));
  }, [svg]);
  return <div ref={place} className={styles['drawn']} aria-hidden="true" />;
}

/** The outlines of several sheets over the ground round them, with their numbers. */
function Outlines({ plan, room }: { readonly plan: PrintPlan; readonly room: Size }) {
  const { shown, pxPerMm } = roomGround(room, plan.ground);
  return plan.sheets.map(({ number, ground }) => {
    const { left, top, width, height } = groundBox(shown, pxPerMm, ground);
    return (
      <div key={number} className={styles['sheet']} style={{ left, top, width, height }}>
        <span className={styles['number']}>{number}</span>
      </div>
    );
  });
}

interface SheetPreviewProps {
  readonly session: PrintSession;
  readonly map: MapAdapter;
  readonly settings: PrintSettings;
  readonly plan: PrintPlan;
  readonly system: ReferenceSystemId;
  /** The page without its map, for as long as the map moves. */
  readonly blank: SvgNode | null;
}

/** The sheet with the map under it, or the sheets on the map; dragged, or moved by the arrow keys. */
export function SheetPreview({ session, map, settings, plan, system, blank }: SheetPreviewProps) {
  const { t, i18n } = useTranslation('print-map');
  const [element, setElement] = useState<HTMLDivElement | null>(null);
  const room = useRoom(element);
  const isOne = plan.sheets.length === 1;
  const { format, scale } = plan.plan;
  const fit = room && pageIn(room, format);
  const behind = useMemo(
    () => (room === null || isOne ? null : roomGround(room, plan.ground)),
    [room, isOne, plan],
  );
  // UNITS: dots to an inch of the paper, as large as it stands on this screen.
  const dpi = fit === null ? 0 : fit.pxPerUm * UM_PER_INCH * window.devicePixelRatio;
  const preview = usePagePreview(session, settings, system, isOne ? Math.round(dpi) : 0, i18n);
  const drag = useDrag((dx, dy, isDone) => {
    if (fit === null) return;
    // UNITS: a micrometre of paper is `scale` micrometres of ground.
    const mmPerPx = behind === null ? scale / 1000 / fit.pxPerUm : 1 / behind.pxPerMm;
    // The sheets stay in the middle of the window: moving the map right takes them west.
    session.move(plan, -dx * mmPerPx, dy * mmPerPx, isDone);
  });
  const isDrawn = preview?.settings === settings;
  let content: ReactNode = null;
  if (room !== null && fit !== null) {
    const { left, top, width, height } = fit.page;
    const under = behind ? { left: 0, top: 0, ...room } : fit.map;
    content = (
      <>
        {isOne && blank !== null && (
          <div className={styles['page']} style={{ left, top, width, height }}>
            <Page svg={isDrawn ? preview.svg : blank} />
          </div>
        )}
        <MapUnder
          session={session}
          map={map}
          plan={plan}
          ground={behind?.shown ?? plan.ground}
          box={under}
          isHidden={isOne && isDrawn}
        />
        {!isOne && <Outlines plan={plan} room={room} />}
      </>
    );
  }
  return (
    <div className={styles['stage']}>
      <div ref={setElement} className={styles['room']}>
        {content}
        <div
          {...drag}
          className={styles['grip']}
          role="application"
          tabIndex={0}
          aria-label={t(isOne ? 'window.preview' : 'window.previewSeveral')}
          data-ready={isOne ? isDrawn : room !== null}
        />
      </div>
      <p className={styles['help']}>{t(isOne ? 'window.dragOne' : 'window.dragSeveral')}</p>
    </div>
  );
}
