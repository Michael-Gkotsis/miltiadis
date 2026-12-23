/**
 * The readout beside what is measured, and the buttons that finish or drop it (M1 plan 8).
 *
 * @remarks
 * Owns: the chip, its place on the screen, what is painted on the live canvas and what is said of
 * it to assistive technology.
 * Does not own: the figures (`../lib/readout.ts`) or the painting itself (`../lib/draw-live.ts`).
 * Runs in: Electron renderer.
 *
 * The figures and the place change with every movement of a drag, so they are written into the
 * elements and never pass through React state (PERF-UI-01). What is said aloud follows at most twice
 * a second.
 */
import type { Geodetic } from '@miltiadis/domain';
import { useEffect, useRef, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import type { MapSettingsStore } from '@/shared/config/index.ts';
import type { LiveOverlay, MapAdapter } from '@/shared/map-adapter/index.ts';
import { Button, VisuallyHidden } from '@/shared/ui/index.ts';
import { anchorOf, paintCross, paintDrawing, pixelOf } from '../lib/draw-live.ts';
import { metresText, readoutOf, type Readout, type Wording } from '../lib/readout.ts';
import type { MeasureSession, MeasureState } from '../model/measure-session.ts';
import { canFinish, type MeasureKind } from '../model/tool-machine.ts';
import styles from './readout-chip.module.css';

/** How far the chip stands from its point, and from the edge of the window. */
const GAP_PX = 14;
const SAY_EVERY_MS = 500;

/** What the chip is about, which decides its buttons. */
function subjectOf({ draft, committed, shownId }: MeasureState): string {
  if (draft.points.length > 0) return canFinish(draft) ? 'drawing-done' : 'drawing';
  const found = committed.find(({ id }) => id === shownId);
  return found === undefined ? '' : `${found.kind} ${String(found.id)}`;
}

/** The place the pointer, or the mark at the centre, would put the next point. */
function nextPlace(map: MapAdapter, isByKeys: boolean): Geodetic | null {
  if (isByKeys) {
    const { latE7, lonE7 } = map.getCenterE7();
    return { latDeg: latE7 / 1e7, lonDeg: lonE7 / 1e7 };
  }
  const at = new Float64Array(2);
  return map.pointer.latest(at) ? { lonDeg: at[0] ?? 0, latDeg: at[1] ?? 0 } : null;
}

interface Shown {
  readonly readout: Readout | null;
  /** The points the chip stands beside: those placed, not the one that follows the pointer. */
  readonly beside: readonly Geodetic[];
}

/** Paints what is being drawn and answers what the chip says of it, if it has anything to say. */
function paintState(
  context: CanvasRenderingContext2D,
  map: MapAdapter,
  { draft, committed, shownId, isByKeys }: MeasureState,
  words: Wording,
  radiiM: readonly number[],
): Shown | null {
  const { tool, points, drag } = draft;
  if (tool !== 'select' && isByKeys) {
    const { latE7, lonE7 } = map.getCenterE7();
    const centre = { latDeg: latE7 / 1e7, lonDeg: lonE7 / 1e7 };
    paintCross(context, pixelOf(map.camera, centre));
  }
  if (tool === 'select' || points.length === 0) {
    const found = committed.find(({ id }) => id === shownId);
    if (found === undefined) return null;
    return { readout: readoutOf(words, found.kind, found.points), beside: found.points };
  }
  const next = drag === null && tool !== 'rings' ? nextPlace(map, isByKeys) : null;
  const last = points.at(-1);
  const isNew = next !== null && (next.latDeg !== last?.latDeg || next.lonDeg !== last.lonDeg);
  const drawn = isNew ? [...points, next] : points;
  const kind: MeasureKind = tool;
  paintDrawing(context, map.camera, { kind, points: drawn, radiiM });
  const readout =
    kind === 'rings'
      ? { main: radiiM.map((radiusM) => metresText(words, radiusM)).join(' · '), detail: '' }
      : readoutOf(words, kind, drawn);
  return { readout, beside: points };
}

interface ChipProps {
  readonly map: MapAdapter;
  readonly session: MeasureSession;
  readonly settings: MapSettingsStore;
  readonly words: Wording;
}

export function ReadoutChip({ map, session, settings, words }: ChipProps) {
  const { t } = useTranslation('measure');
  const subject = useSyncExternalStore(session.store.subscribe, () =>
    subjectOf(session.store.getState()),
  );
  const chip = useRef<HTMLDivElement>(null);
  const main = useRef<HTMLSpanElement>(null);
  const detail = useRef<HTMLSpanElement>(null);
  const said = useRef<HTMLSpanElement>(null);
  const { locale, reference, system, decimalYear } = words;
  const { t: measureT } = words;

  useEffect(() => {
    const written: Wording = { t: measureT, locale, reference, system, decimalYear };
    let sayingAt = 0;
    let saying: number | undefined;
    const say = (text: string): void => {
      window.clearTimeout(saying);
      saying = window.setTimeout(
        () => {
          sayingAt = performance.now();
          if (said.current !== null && said.current.textContent !== text) {
            said.current.textContent = text;
          }
        },
        Math.max(0, sayingAt + SAY_EVERY_MS - performance.now()),
      );
    };
    const paint: Parameters<LiveOverlay['draw']>[0] = (context) => {
      const state = session.store.getState();
      const shown = paintState(context, map, state, written, settings.store.getState().radiiM);
      const element = chip.current;
      if (element === null || main.current === null || detail.current === null) return;
      const anchor = shown === null ? null : anchorOf(map.camera, shown.beside);
      element.hidden = anchor === null;
      if (anchor === null) {
        say('');
        return;
      }
      const first = shown?.readout?.main ?? measureT('chip.next');
      const second = shown?.readout?.detail ?? '';
      main.current.textContent = first;
      detail.current.textContent = second;
      say(`${first} ${second}`.trim());
      const box = context.canvas.getBoundingClientRect();
      const { offsetWidth: width, offsetHeight: height } = element;
      const [x, y] = anchor;
      // Above and to the right of its point, and inside the window.
      const left = Math.min(box.left + x + GAP_PX, window.innerWidth - width - GAP_PX);
      const above = box.top + y - height - GAP_PX;
      const top = above < box.top + GAP_PX ? box.top + y + GAP_PX : above;
      element.style.transform = `translate(${String(Math.round(left))}px, ${String(Math.round(top))}px)`;
    };
    const repaint = (): void => {
      const { draft, shownId } = session.store.getState();
      if (draft.tool !== 'select' || shownId !== null) {
        map.live.draw(paint);
        return;
      }
      // At rest there is no canvas over the map and nothing is painted.
      if (chip.current !== null && !chip.current.hidden) {
        chip.current.hidden = true;
        say('');
      }
      map.live.clear();
    };
    repaint();
    const stops = [
      session.store.subscribe(repaint),
      settings.store.subscribe(repaint),
      map.pointer.onChange(repaint),
    ];
    return () => {
      for (const stop of stops) stop();
      window.clearTimeout(saying);
      map.live.clear();
    };
  }, [map, session, settings, measureT, locale, reference, system, decimalYear, subject]);

  const [subjectKind = '', subjectId] = subject.split(' ');
  return (
    <>
      <div ref={chip} className={styles['chip']} role="group" aria-label={t('chip.label')} hidden>
        <span ref={main} className={styles['main']} data-measure="main" />
        <span ref={detail} className={styles['detail']} data-measure="detail" />
        {subject !== '' && (
          <span className={styles['actions']}>
            {subjectKind === 'drawing-done' && (
              <Button
                variant="primary"
                onPress={() => {
                  session.send({ type: 'finish' });
                }}
              >
                {t('chip.done')}
              </Button>
            )}
            {subjectKind.startsWith('drawing') ? (
              <Button
                onPress={() => {
                  session.send({ type: 'cancel' });
                }}
              >
                {t('chip.cancel')}
              </Button>
            ) : (
              <>
                {subjectKind === 'distance' && (
                  <Button
                    onPress={() => {
                      session.extend(Number(subjectId));
                    }}
                  >
                    {t('chip.addLeg')}
                  </Button>
                )}
                <Button variant="ghost" onPress={session.dismiss}>
                  {t('chip.close')}
                </Button>
              </>
            )}
          </span>
        )}
      </div>
      <VisuallyHidden>
        <span ref={said} aria-live="polite" />
      </VisuallyHidden>
    </>
  );
}
