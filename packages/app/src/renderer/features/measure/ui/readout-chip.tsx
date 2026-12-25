/**
 * The readout of what is measured, and the buttons that finish or drop it (M1 plan 8).
 *
 * @remarks
 * Owns: the chip, its place on the screen, what is painted on the live canvas and what is said of
 * it to assistive technology.
 * Does not own: the figures (`../lib/readout.ts`) or the painting itself (`../lib/draw-live.ts`).
 * Runs in: Electron renderer.
 *
 * The chip stands in the bottom left corner of the map and never beside the drawing: there it covered
 * the ground on which the next point goes. The buttons come first and "Cancel" before "Done", so that
 * neither moves when the figures grow or "Done" appears.
 *
 * The figures and the place change with every movement of a drag, so they are written into the
 * elements and never pass through React state (PERF-UI-01). What is said aloud follows at most twice
 * a second.
 */
import type { Geodetic } from '@miltiadis/domain';
import { useEffect, useRef, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import type { MapSettingsStore } from '@/shared/config/index.ts';
import { useKeyOf } from '@/shared/lib/index.ts';
import type { LiveOverlay, MapAdapter } from '@/shared/map-adapter/index.ts';
import { Button, VisuallyHidden } from '@/shared/ui/index.ts';
import { carried } from '../lib/changes.ts';
import { coursePaths, isShaped, legCourse } from '../lib/course.ts';
import {
  paintCross,
  paintDrawing,
  paintHandles,
  paintHighlight,
  paintJoin,
  paintPreview,
  paintTyped,
  pixelOf,
  type LiveScene,
} from '../lib/draw-live.ts';
import { outlinesOf } from '../lib/outlines.ts';
import { edgesOf, gripsOf } from '../lib/figures.ts';
import { paletteOf } from '../lib/paints.ts';
import { centreOf, pointerOf } from '../lib/places.ts';
import {
  metresText,
  readoutOf,
  shapedReadoutOf,
  summaryOf,
  type Readout,
  type Wording,
} from '../lib/readout.ts';
import { isSamePlace, legsOf, pathsOf, type PointOf } from '../lib/shape.ts';
import { FIGURE_STYLE, type Measurement } from '../model/measurement.ts';
import { draftLineOf, newDrawing } from '../model/new-drawing.ts';
import { shownOf, type MeasureState, type Target } from '../model/measure-state.ts';
import { type MeasureSession } from '../model/measure-session.ts';
import {
  isEdge,
  isOfOne,
  isPath,
  isWords,
  MEASURE_KINDS,
  type MeasureKind,
} from '../model/kinds.ts';
import { firstLookOf } from '../model/look.ts';
import { canFinish } from '../model/tool-machine.ts';
import styles from './readout-chip.module.css';

/** How far the chip stands from the edges of the map. */
const GAP_PX = 12;
const SAY_EVERY_MS = 500;

/** What the chip is about, which decides its buttons. */
function subjectOf({ draft, committed, shownId, isBending }: MeasureState): string {
  if (isBending) return 'bending';
  if (draft.points.length > 0) {
    const { tool } = draft;
    const hasAngles = tool !== 'select' && !isOfOne(tool) && !isWords(tool);
    return `drawing${canFinish(draft) ? '-done' : ''} ${hasAngles ? 'angles' : ''}`;
  }
  const found = committed.find(({ id }) => id === shownId);
  // Rings and a text say all they have on the map.
  if (found === undefined || isOfOne(found.kind) || isWords(found.kind)) return '';
  // What can be added to does so from here.
  const kind = isPath(found.kind) ? 'path' : isEdge(found.kind) ? 'edge' : found.kind;
  return `${kind} ${String(found.id)}`;
}

/** What the chip says; `readout` is null while there is one point only. */
interface Shown {
  readonly readout: Readout | null;
}

/** The shown drawing while one of its points is moved. */
const movedOf = ({ moving, shownId }: MeasureState): Target | null =>
  moving === null || shownId === null ? null : { id: shownId };

const sceneOf = (map: MapAdapter): LiveScene => ({
  camera: map.camera,
  palette: paletteOf(map.palette()),
});

/** Lights up what is pointed at in the list, else what is chosen or moved. */
function paintLit(
  context: CanvasRenderingContext2D,
  map: MapAdapter,
  state: MeasureState,
  isSeen: (id: number) => boolean,
): void {
  const { hinted, picked, moving, committed } = state;
  const target = hinted ?? picked ?? movedOf(state);
  if (target === null || (hinted === null && !isSeen(target.id))) return;
  const shown = shownOf(state);
  const found = target.id === shown?.id ? shown : committed.find(({ id }) => id === target.id);
  if (found === undefined) return;
  const leg = target.leg !== undefined ? legsOf(found)[target.leg] : undefined;
  const points = leg === undefined ? gripsOf(found) : [leg.a, leg.b];
  paintHighlight(context, sceneOf(map), {
    outlines:
      target.leg === undefined ? outlinesOf(found) : [legCourse(found, target.leg) ?? points],
    points,
    chosen: moving?.to ?? target.at ?? null,
    isStrong: hinted !== null,
  });
  if (hinted === null)
    paintHandles(
      context,
      sceneOf(map),
      found.bends.map(({ via }) => via),
    );
}

/** Lights up what is chosen together, and what a drag takes along where it will be let go. */
function paintChosen(
  context: CanvasRenderingContext2D,
  map: MapAdapter,
  { committed, several, carrying }: MeasureState,
  { chosenIds, isShownOnMap, isLocked }: MeasureSession,
): void {
  if (several.length === 0 && carrying === null) return;
  const ids = chosenIds();
  for (const each of committed) {
    if (!ids.includes(each.id) || !isShownOnMap(each.id)) continue;
    const isTaken = carrying !== null && !isLocked(each.id);
    const found = isTaken ? carried(each, carrying.from, carrying.to) : each;
    paintHighlight(context, sceneOf(map), {
      outlines: outlinesOf(found),
      points: gripsOf(found),
      chosen: null,
      isStrong: isTaken,
    });
  }
}

/** The points before the one that a leg goes on from, where it makes a line longer. */
function pathTo(committed: readonly Measurement[], onto: PointOf | null): readonly Geodetic[] {
  const base = committed.find(({ id }) => id === onto?.id);
  if (base === undefined || onto === null) return [];
  const path = pathsOf(base).find((each) => isSamePlace(each.at(-1), onto.at));
  return path?.slice(0, -1) ?? [];
}

/** Paints what is being drawn and answers what the chip says of it, if it has anything to say. */
function paintState(
  context: CanvasRenderingContext2D,
  map: MapAdapter,
  state: MeasureState,
  words: Wording,
  session: MeasureSession,
): Shown | null {
  const { draft, onto, committed, isByKeys, nextRings, moving } = state;
  const isSeen = session.isShownOnMap;
  const { tool, points, drag } = draft;
  const radiiM = nextRings.map(({ radiusM }) => radiusM);
  paintLit(context, map, state, isSeen);
  paintChosen(context, map, state, session);
  if (tool !== 'select' && isByKeys) {
    paintCross(context, sceneOf(map), pixelOf(map.camera, centreOf(map)));
  }
  const pointed = isByKeys ? centreOf(map) : pointerOf(map);
  const next =
    tool === 'select' || drag !== null || pointed === null ? null : session.join(pointed);
  // Before the point is let go: which one it will join.
  const placed = moving?.to ?? (drag === null ? next : points[drag.index]);
  if (placed != null && session.isJoined(placed))
    paintJoin(context, sceneOf(map), pixelOf(map.camera, placed));
  if (tool === 'rings' && points.length === 0 && state.shownId === null) {
    // What a press would put down: at the pointer, or in the middle while a slider is moved.
    const centre = next ?? session.join(centreOf(map));
    paintDrawing(context, sceneOf(map), { kind: tool, points: [centre], radiiM });
  }
  if (state.typedLeg !== null) {
    const { a, b } = state.typedLeg;
    paintTyped(
      context,
      sceneOf(map),
      state.typedLeg,
      readoutOf(words, 'distance', [a, b])?.main ?? '',
    );
  }
  if (state.isBending && state.bent === null) return { readout: null };
  if (tool === 'select' || points.length === 0) {
    const found = shownOf(state);
    // With its layer off there is nothing on the map that the readout would belong to.
    const readout =
      found === undefined || !isSeen(found.id) ? null : summaryOf(words, found, state.picked?.leg);
    return readout === null ? null : { readout };
  }
  const isNew = next !== null && tool !== 'rings' && !isSamePlace(points.at(-1), next);
  const drawn = isNew ? [...points, next] : points;
  const kind: MeasureKind = tool;
  if (!MEASURE_KINDS.some((each) => each === kind)) {
    return paintNew(context, map, state, words, { kind, drawn });
  }
  const line = { ...draftLineOf(state), points: drawn };
  const [course = drawn] = kind === 'distance' ? coursePaths(line) : [drawn];
  paintDrawing(context, sceneOf(map), { kind, points: drawn, course, radiiM });
  if (kind === 'distance' && isShaped(line)) {
    return { readout: shapedReadoutOf(words, line, null, isNew || drag !== null) };
  }
  const readout =
    kind === 'rings'
      ? { main: radiiM.map((radiusM) => metresText(words, radiusM)).join(' · '), detail: '' }
      : readoutOf(words, kind, [...pathTo(committed, onto), ...drawn]);
  return { readout };
}

/** Paints a drawing under way that is no measurement, as it will be when it is let go. */
function paintNew(
  context: CanvasRenderingContext2D,
  map: MapAdapter,
  state: MeasureState,
  words: Wording,
  { kind, drawn }: { readonly kind: MeasureKind; readonly drawn: readonly Geodetic[] },
): Shown {
  const { draft } = state;
  if (drawn.length < 2 && !isOfOne(kind)) {
    paintPreview(context, sceneOf(map), NOTHING_YET, { edges: [], lines: [], points: drawn });
    return { readout: null };
  }
  const isPen = draft.drag?.isStroke === true;
  // Under the pen the stroke is shown as it is: it is made simple when it is let go.
  const made = isPen
    ? null
    : newDrawing(state, kind, { id: 0, points: drawn, view: map.camera.view() });
  const look =
    made ?? newDrawing(state, kind, { id: 0, points: drawn.slice(0, 2), view: map.camera.view() });
  const isNote = kind === 'note';
  const edges = made === null ? [] : edgesOf(made);
  const isLine = made === null || edges.length === 0 || kind === 'corridor';
  const lines = isLine ? (made === null || isNote ? [drawn] : coursePaths(made)) : edges;
  const points = isPen ? [] : draft.points;
  paintPreview(context, sceneOf(map), look, { edges, lines, points });
  return { readout: made === null ? null : summaryOf(words, made) };
}

const NOTHING_YET = {
  look: firstLookOf('line'),
  paint: 'black',
  labelStyle: FIGURE_STYLE,
} as const;

interface ChipProps {
  readonly map: MapAdapter;
  readonly session: MeasureSession;
  readonly settings: MapSettingsStore;
  readonly words: Wording;
}

export function ReadoutChip({ map, session, settings, words }: ChipProps) {
  const { t } = useTranslation('measure');
  const keyOf = useKeyOf();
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
      const shown = paintState(context, map, state, written, session);
      const element = chip.current;
      if (element === null || main.current === null || detail.current === null) return;
      element.hidden = shown === null;
      if (shown === null) {
        say('');
        return;
      }
      const next = state.isBending ? measureT('chip.bend') : measureT('chip.next');
      const first = shown.readout?.main ?? next;
      const second = shown.readout?.detail ?? '';
      main.current.textContent = first;
      detail.current.textContent = second;
      say(`${first} ${second}`.trim());
      const box = context.canvas.getBoundingClientRect();
      const left = box.left + GAP_PX;
      const top = box.bottom - element.offsetHeight - GAP_PX;
      element.style.transform = `translate(${String(Math.round(left))}px, ${String(Math.round(top))}px)`;
    };
    const repaint = (): void => {
      const { draft, shownId, hinted, isBending, several } = session.store.getState();
      const isChosen = shownId !== null || several.length > 0;
      if (draft.tool !== 'select' || isChosen || hinted !== null || isBending) {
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
      map.onLook(repaint),
    ];
    return () => {
      for (const stop of stops) stop();
      window.clearTimeout(saying);
      map.live.clear();
    };
  }, [map, session, settings, measureT, locale, reference, system, decimalYear, subject]);

  const [subjectKind = '', more = ''] = subject.split(' ');
  const { subscribe, getState } = session.store;
  const isAngleFixed = useSyncExternalStore(subscribe, () => getState().isAngleFixed);
  const isJoinOff = useSyncExternalStore(subscribe, () => getState().isJoinOff);
  const isByNumbers = useSyncExternalStore(subscribe, () => getState().isByNumbers);
  const byNumbers = (
    <Button
      isPressed={isByNumbers}
      onPress={() => {
        session.setByNumbers(!isByNumbers);
      }}
    >
      {t('chip.byNumbers')}
    </Button>
  );
  const key = (name: string | undefined) =>
    name !== undefined && <kbd className={styles['key']}>{name}</kbd>;
  return (
    <>
      <div ref={chip} className={styles['chip']} role="group" aria-label={t('chip.label')} hidden>
        {subject !== '' && (
          <span className={styles['actions']}>
            {more === 'angles' && (
              <>
                <Button
                  isPressed={isAngleFixed}
                  onPress={() => {
                    session.store.setState({ isAngleFixed: !isAngleFixed });
                  }}
                >
                  {t('chip.angles')} {key(t('keys.angles'))}
                </Button>
                <Button
                  isPressed={isJoinOff}
                  onPress={() => {
                    session.store.setState({ isJoinOff: !isJoinOff });
                  }}
                >
                  {t('chip.noJoining')} {key(t('keys.noJoining'))}
                </Button>
                {byNumbers}
              </>
            )}
            {subjectKind === 'bending' && (
              <Button
                variant="primary"
                onPress={() => {
                  session.setBending(false);
                }}
              >
                {t('chip.done')} {key(keyOf('cancel'))}
              </Button>
            )}
            {subjectKind === 'bending' ? null : subjectKind.startsWith('drawing') ? (
              <Button
                onPress={() => {
                  session.send({ type: 'cancel' });
                }}
              >
                {t('chip.cancel')} {key(keyOf('cancel'))}
              </Button>
            ) : (
              <>
                {subjectKind === 'path' && (
                  <>
                    <Button
                      onPress={() => {
                        session.extend();
                      }}
                    >
                      {t('chip.addLeg')} {key(keyOf('addLeg'))}
                    </Button>
                    {byNumbers}
                  </>
                )}
                <Button variant="ghost" onPress={session.dismiss}>
                  {t('chip.close')} {key(keyOf('cancel'))}
                </Button>
              </>
            )}
            {subjectKind === 'drawing-done' && (
              <Button
                variant="primary"
                onPress={() => {
                  session.send({ type: 'finish' });
                }}
              >
                {t('chip.done')} {key(keyOf('finish'))}
              </Button>
            )}
          </span>
        )}
        <span className={styles['figures']}>
          <span ref={main} className={styles['main']} data-measure="main" />
          <span ref={detail} className={styles['detail']} data-measure="detail" />
        </span>
      </div>
      <VisuallyHidden>
        <span ref={said} aria-live="polite" />
      </VisuallyHidden>
    </>
  );
}
