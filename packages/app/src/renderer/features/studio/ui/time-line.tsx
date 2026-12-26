import type { SavedStep, SavedVideo } from '@miltiadis/domain';
import { useRef, type KeyboardEvent, type PointerEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { rowsOf, snapped, stayOf, type Row } from '../lib/rows.ts';
import { beginningAt, edgesOf, endingAt, movedBy, movedWithRest } from '../lib/step-edits.ts';
import { FRAMES_PER_S } from '../lib/video-size.ts';
import type { Studio, StudioThing } from '../model/studio.ts';
import { ThingMark } from './things-list.tsx';
import styles from './time-line.module.css';
import { clockOf, secondsOf, useNames } from './use-names.ts';
import { useSize } from './use-size.ts';
import { useStudioState, useThings, useVideo } from './use-studio.ts';

interface TimeLineProps {
  readonly studio: Studio;
  readonly video: SavedVideo;
  readonly zoom: number;
}

/** UNITS: CSS pixels. */
const NEAR_PX = 8;
const HANDLE_PX = 12;
const MOVED_PX = 3;
const TICK_PX = 90;
const TICKS_MS = [100, 200, 500, 1000, 2000, 5000, 10_000, 30_000, 60_000, 300_000, 600_000];

/** What is drawn while a bar is held. */
interface Held {
  readonly step: SavedStep;
  readonly steps: readonly SavedStep[];
  readonly part: 'start' | 'end' | 'all';
  readonly x: number;
  readonly gesture: string;
  hasMoved: boolean;
}

let gestures = 0;

const endOf = ({ startMs, lengthMs }: SavedStep): number => startMs + lengthMs;

interface BarProps {
  readonly studio: Studio;
  readonly video: SavedVideo;
  readonly step: SavedStep;
  /** UNITS: CSS pixels to a millisecond. */
  readonly scale: number;
  readonly color: string;
  readonly name: string;
  readonly word: string;
  readonly isChosen: boolean;
}

/** One step: pressed to choose it, drawn to move it, drawn by an end to begin or end elsewhere. */
function Bar({ studio, video, step, scale, color, name, word, isChosen }: BarProps) {
  const { t } = useTranslation('studio');
  const held = useRef<Held | null>(null);
  const onPointerDown = (event: PointerEvent<HTMLButtonElement>): void => {
    if (event.button !== 0) return;
    const box = event.currentTarget.getBoundingClientRect();
    const [left, right] = [event.clientX - box.left, box.right - event.clientX];
    const hasEnds = box.width >= HANDLE_PX * 3;
    event.currentTarget.setPointerCapture(event.pointerId);
    gestures += 1;
    held.current = {
      step,
      steps: video.steps,
      part: hasEnds && right <= HANDLE_PX ? 'end' : hasEnds && left <= HANDLE_PX ? 'start' : 'all',
      x: event.clientX,
      gesture: `studio-bar-${String(gestures)}`,
      hasMoved: false,
    };
  };
  const onPointerMove = (event: PointerEvent): void => {
    const now = held.current;
    if (now === null) return;
    const dx = event.clientX - now.x;
    if (!now.hasMoved && Math.abs(dx) < MOVED_PX) return;
    now.hasMoved = true;
    const { step: from, steps } = now;
    // To the ends of the others and to the moment that is shown; with Alt to any moment.
    const others = steps.filter(({ id }) => id !== from.id);
    const edges = [...edgesOf(others, video.lengthMs), Math.round(studio.store.getState().atMs)];
    const to = (ms: number): number =>
      Math.round(event.altKey ? ms : snapped(ms, edges, NEAR_PX / scale));
    const byMs = dx / scale;
    const edit = (): readonly SavedStep[] => {
      if (now.part === 'start')
        return beginningAt(steps, from.id, Math.max(0, to(from.startMs + byMs)));
      if (now.part === 'end') return endingAt(steps, from.id, to(endOf(from) + byMs));
      // By whichever of its ends comes nearest to an edge.
      const free = Math.round(byMs);
      const drawn = [to(from.startMs + byMs) - from.startMs, to(endOf(from) + byMs) - endOf(from)]
        .filter((each) => each !== free)
        .sort((a, b) => Math.abs(a - free) - Math.abs(b - free));
      const by = drawn[0] ?? free;
      return (event.shiftKey ? movedWithRest : movedBy)(steps, from.id, by);
    };
    studio.videos.editSteps(video.id, edit, now.gesture, steps);
  };
  const letGo = (): void => {
    held.current = null;
  };
  return (
    <button
      type="button"
      className={styles['bar']}
      style={{ left: step.startMs * scale, width: step.lengthMs * scale }}
      aria-pressed={isChosen}
      aria-label={t('time.bar', {
        name,
        what: word,
        from: secondsOf(step.startMs),
        to: secondsOf(endOf(step)),
      })}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={letGo}
      onPointerCancel={letGo}
      onClick={() => {
        studio.pick(step.id);
      }}
    >
      <span className={styles['fill']} style={{ background: color }} />
      <span className={styles['word']} title={word}>
        {word}
      </span>
    </button>
  );
}

function Playhead({ studio, scale }: { readonly studio: Studio; readonly scale: number }) {
  const atMs = useStudioState(studio, (state) => state.atMs);
  return (
    <span
      className={styles['playhead']}
      style={{ transform: `translateX(${String(atMs * scale)}px)` }}
      aria-hidden="true"
    />
  );
}

/** The scale of the time, on which the moment is chosen. */
function Ruler({ studio, video, scale }: Omit<TimeLineProps, 'zoom'> & { readonly scale: number }) {
  const { t } = useTranslation('studio');
  const atMs = useStudioState(studio, (state) => Math.round(state.atMs));
  const every = TICKS_MS.find((ms) => ms * scale >= TICK_PX) ?? 600_000;
  const count = scale > 0 ? Math.floor(video.lengthMs / every) + 1 : 0;
  const goTo = (event: PointerEvent<HTMLDivElement>): void => {
    studio.seek((event.clientX - event.currentTarget.getBoundingClientRect().left) / scale);
  };
  const onKeyDown = (event: KeyboardEvent): void => {
    const by = event.shiftKey ? 1000 : 1000 / FRAMES_PER_S;
    const to = { ArrowRight: atMs + by, ArrowLeft: atMs - by, Home: 0, End: video.lengthMs };
    if (!(event.key in to)) return;
    event.preventDefault();
    event.stopPropagation();
    studio.seek(to[event.key as keyof typeof to]);
  };
  return (
    <div
      className={styles['ruler']}
      role="slider"
      tabIndex={0}
      aria-label={t('time.moment')}
      aria-valuemin={0}
      aria-valuemax={video.lengthMs}
      aria-valuenow={atMs}
      aria-valuetext={clockOf(atMs)}
      onKeyDown={onKeyDown}
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        goTo(event);
      }}
      onPointerMove={(event) => {
        if (event.buttons !== 0) goTo(event);
      }}
    >
      {Array.from({ length: count }, (_, i) => (
        <span key={i} className={styles['tick']} style={{ left: i * every * scale }}>
          {(video.lengthMs - i * every) * scale > TICK_PX / 2 && clockOf(i * every, every < 1000)}
        </span>
      ))}
    </div>
  );
}

const PLAIN = 'var(--track)';
const VIEW = 'var(--line-selected)';

function colorOf({ thing }: Row, things: readonly StudioThing[]): string {
  if (thing.of === 'view') return VIEW;
  if (thing.of !== 'drawing' && thing.of !== 'kept') return PLAIN;
  return things.find(({ of, id }) => of === thing.of && id === thing.id)?.color ?? PLAIN;
}

/** Every step over the time, one row for each thing. */
export function TimeLine({ studio, video, zoom }: TimeLineProps) {
  const { t } = useTranslation('studio');
  const room = useRef<HTMLDivElement>(null);
  const { width } = useSize(room);
  const things = useThings(studio);
  const { step: chosen } = useVideo(studio);
  const { thingName, partName, stepWord } = useNames(studio);
  const scale = (width * zoom) / video.lengthMs;
  const rows = rowsOf(video.steps);
  /** The zoom of the view before each of its steps. */
  const zoomBefore = (step: SavedStep): number =>
    video.steps
      .filter(({ thing, startMs }) => thing.of === 'view' && startMs < step.startMs)
      .sort((a, b) => a.startMs - b.startMs)
      .at(-1)?.view?.zoomMilli ?? video.view.zoomMilli;
  return (
    <section className={styles['timeLine']} aria-label={t('time.label')} data-time-line>
      <div className={styles['names']}>
        <span className={styles['corner']} />
        {rows.map((row) => {
          const [first] = row.lanes[0] ?? [];
          return (
            <span
              key={row.key}
              className={styles['name']}
              style={{ gridRowEnd: `span ${String(row.lanes.length)}` }}
            >
              <ThingMark row={row} things={things} />
              <span className={styles['words']}>{first && thingName(first, video)}</span>
            </span>
          );
        })}
      </div>
      <div ref={room} className={styles['room']}>
        <div className={styles['track']} style={{ width: `${String(zoom * 100)}%` }}>
          <Ruler studio={studio} video={video} scale={scale} />
          {rows.map((row) => (
            <div key={row.key} className={styles['row']}>
              {row.lanes.map((lane, i) => (
                <div key={i} className={styles['lane']}>
                  {lane
                    .filter(({ kind }) => kind === 'appears')
                    .map((step) => {
                      const { fromMs, toMs } = stayOf(step, video.steps, video.lengthMs);
                      return (
                        <span
                          key={step.id}
                          className={styles['stay']}
                          style={{
                            left: fromMs * scale,
                            width: (toMs - fromMs) * scale,
                            background: colorOf(row, things),
                          }}
                        />
                      );
                    })}
                  {lane.map((step) => (
                    <Bar
                      key={step.id}
                      studio={studio}
                      video={video}
                      step={step}
                      scale={scale}
                      color={colorOf(row, things)}
                      name={thingName(step, video)}
                      word={[partName(step), stepWord(step, zoomBefore(step))]
                        .filter(Boolean)
                        .join(': ')}
                      isChosen={step.id === chosen?.id}
                    />
                  ))}
                </div>
              ))}
            </div>
          ))}
          <Playhead studio={studio} scale={scale} />
        </div>
      </div>
    </section>
  );
}
