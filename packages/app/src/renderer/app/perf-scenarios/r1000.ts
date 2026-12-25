/**
 * The R-1000 scenario (M1 plan 4.12, 5.5, 10.6): 1,000 moving points on the open pack, on either
 * point path, at a tick rate, with the view still or on the scripted path.
 *
 * @remarks
 * Owns: the window of the movement, publishing ticks at their rate, the blend between two ticks,
 * the frame times and turnaround of a run, and the counters of the instanced path.
 * Does not own: the movement (`r1000-motion.ts`), the camera path (`play-pan-zoom.ts`), drawing
 * the points (`shared/map-adapter`) or the statistics (`@miltiadis/tools`, `src/bench/`).
 * Runs in: Electron renderer.
 *
 * Every run asks for a frame at every animation frame, with both paths and both views, so that a
 * frame that is slow or missing shows: drawing never pauses, and a gap over 100 ms is a frame.
 */
import type { MapAdapter, PointPath, PointPathKind } from '@/shared/map-adapter/index.ts';
import type { R1000Counters, R1000Figures, R1000Request, R1000Run } from './api.ts';
import { playPanZoom } from './play-pan-zoom.ts';
import { panZoomPose } from './pan-zoom-path.ts';
import { createMotion, R1000_COUNT } from './r1000-motion.ts';

/** The window of the movement, or the whole frame of a smaller pack. */
const WINDOW_MM = 5_000_000;
/** The view that stands still: the whole window in 900 pixels of height. */
const STILL_ZOOM = 13.4;
const SEED = 0x6d31;
/** Ticks that the counters are taken over. */
const COUNTED_TICKS = 60;
/** The map is at rest before a run: no frame for this long. */
const QUIET_MS = 1000;
const QUIET_LIMIT_MS = 60_000;

/** The points of one run on the map, with their ticks. */
function stage(
  map: MapAdapter,
  { frame }: R1000Request,
  kind: PointPathKind,
  ticksPerSecond: number,
) {
  const widthMm = Math.min(WINDOW_MM, frame.widthM * 1000);
  const heightMm = Math.min(WINDOW_MM, frame.heightM * 1000);
  const window = {
    eastMm: Math.round((frame.widthM * 1000 - widthMm) / 2),
    northMm: Math.round((frame.heightM * 1000 - heightMm) / 2),
    widthMm,
    heightMm,
  };
  const writer = map.instanceWriter(frame, window);
  const motion = createMotion(SEED, window, ticksPerSecond);
  const path = map.addPointPath(kind, { origin: writer.origin, capacity: R1000_COUNT });
  const buffer = new ArrayBuffer(R1000_COUNT * writer.instanceBytes);
  const view = new DataView(buffer);
  let tickId = 0;
  return {
    path,
    /** Moves on by `ticks` and publishes where the points then are. */
    publish(ticks: number): Promise<void> {
      for (let i = 0; i < ticks; i += 1) motion.step();
      for (let i = 0; i < R1000_COUNT; i += 1) writer.write(view, i, motion.instance(i));
      tickId += 1;
      return path.publish({ buffer, count: R1000_COUNT, tickId });
    },
    published: () => tickId,
  };
}

/** The frame intervals of the map over `durationMs`. */
function watch(map: MapAdapter, durationMs: number): Promise<readonly number[]> {
  return new Promise((resolve) => {
    const intervalsMs: number[] = [];
    const release = map.holdMotion();
    const stop = map.onFrame((intervalMs) => intervalsMs.push(intervalMs));
    setTimeout(() => {
      stop();
      release();
      resolve(intervalsMs);
    }, durationMs);
  });
}

/** Publishes at the tick rate and blends at every animation frame, until the returned stop. */
function run(
  map: MapAdapter,
  staged: ReturnType<typeof stage>,
  ticksPerSecond: number,
  turnaroundMs: number[],
): () => void {
  const periodMs = 1000 / ticksPerSecond;
  const startMs = performance.now();
  let done = 0;
  let publishedMs = startMs;
  const timer = setInterval(() => {
    const nowMs = performance.now();
    // A timer that was late catches up in one publish, as a simulation that runs on would.
    const due = Math.floor((nowMs - startMs) / periodMs) - done;
    if (due < 1) return;
    done += due;
    publishedMs = nowMs;
    void staged.publish(due).then(() => turnaroundMs.push(performance.now() - nowMs));
  }, periodMs / 2);
  let request = 0;
  const blend = (): void => {
    staged.path.setAlpha((performance.now() - publishedMs) / periodMs);
    map.repaint();
    request = requestAnimationFrame(blend);
  };
  request = requestAnimationFrame(blend);
  return () => {
    clearInterval(timer);
    cancelAnimationFrame(request);
  };
}

export async function playR1000(
  map: MapAdapter,
  request: R1000Run,
  untilQuiet: (quietMs: number, limitMs: number) => Promise<boolean>,
): Promise<R1000Figures> {
  const { anchor, camera, durationMs, path: kind, ticksPerSecond } = request;
  const staged = stage(map, request, kind, ticksPerSecond);
  const turnaroundMs: number[] = [];
  let stop = (): void => undefined;
  try {
    await staged.publish(0);
    map.camera.jumpTo(
      camera === 'scripted'
        ? panZoomPose(0, anchor)
        : { center: anchor, zoom: STILL_ZOOM, bearingDeg: 0, pitchDeg: 0, relief: null },
    );
    await untilQuiet(QUIET_MS, QUIET_LIMIT_MS);
    const before = staged.path.counters();
    const first = staged.published();
    stop = run(map, staged, ticksPerSecond, turnaroundMs);
    const intervalsMs =
      camera === 'scripted'
        ? (await playPanZoom(map, anchor)).intervalsMs
        : await watch(map, durationMs);
    stop();
    const after = staged.path.counters();
    return {
      intervalsMs,
      turnaroundMs: [...turnaroundMs],
      publishes: staged.published() - first,
      droppedTicks: after.droppedTicks - before.droppedTicks,
    };
  } finally {
    stop();
    staged.path.remove();
  }
}

/** The next frame that the map draws. */
function drawn(map: MapAdapter): Promise<void> {
  const before = map.frameCount();
  return new Promise((resolve) => {
    const look = (): void => {
      if (map.frameCount() > before) resolve();
      else requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  });
}

/** Draws of each frame and bytes uploaded for each tick by the instanced path. */
export async function countPathB(map: MapAdapter, request: R1000Request): Promise<R1000Counters> {
  const staged = stage(map, request, 'instanced', 1);
  const path: PointPath = staged.path;
  try {
    await staged.publish(0);
    await drawn(map);
    const before = path.counters();
    const frames = map.frameCount();
    for (let tick = 0; tick < COUNTED_TICKS; tick += 1) {
      await staged.publish(1);
      await drawn(map);
      // A frame between two ticks draws and uploads nothing.
      path.setAlpha(0.5);
      await drawn(map);
      path.setAlpha(1);
    }
    await drawn(map);
    const after = path.counters();
    return {
      draws: after.draws - before.draws,
      frames: map.frameCount() - frames,
      uploadBytes: after.uploadBytes - before.uploadBytes,
      ticks: COUNTED_TICKS,
    };
  } finally {
    path.remove();
  }
}
