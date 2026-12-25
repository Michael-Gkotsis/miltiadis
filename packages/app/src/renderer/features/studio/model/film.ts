/**
 * Saving a video: every frame drawn, encoded and written (M2 plan 1.11, T106; ADR-0080).
 *
 * @remarks
 * Owns: `film`: asking where to save, the order of the frames, how far it is and how long it takes, giving up without leaving a
 * part of a file; `saveSteps`: the number of a file and cutting it into pieces, also for `step-pictures.ts`.
 * Does not own: a frame (`frames.ts`), the encoder (`shared/video`), or the dialog and the disk
 * (`export:video`).
 * Runs in: Electron renderer.
 */
import { frameCountOf, frameTimeMs } from '@miltiadis/domain';
import { MAX_VIDEO_PIECE_BYTES, type FileExport, type VideoSaveStep } from '@/shared/api/index.ts';
import { createVideoWriter, type VideoFormat, type VideoWriter } from '@/shared/video/index.ts';
import { createTimeLeft } from '../lib/time-left.ts';
import { FRAMES_PER_S } from '../lib/video-size.ts';
import type { Frames } from './frames.ts';

export interface FilmWish {
  readonly format: VideoFormat;
  readonly name: string;
  readonly lengthMs: number;
  readonly widthPx: number;
  readonly heightPx: number;
}

export type Saves = Pick<FileExport, 'video'>;

type Step = VideoSaveStep extends infer Each
  ? Each extends unknown
    ? Omit<Each, 'id'>
    : never
  : never;
/** Does one step of saving one file. */
export type SaveSteps = (
  step: Step | { readonly do: 'append'; readonly bytes: Uint8Array },
) => Promise<boolean>;

let lastId = 0;

/**
 * The steps of saving a file of its own: they carry its number, so that what comes late of a file that was
 * stopped does not reach the next one. A piece of any length is sent in pieces that main takes. A step throws
 * when main could not do it.
 */
export function saveSteps(saves: Saves): SaveSteps {
  lastId += 1;
  const id = lastId;
  const send = async (step: Step): Promise<boolean> => {
    const reply = await saves.video({ ...step, id });
    if (!reply.ok) throw new Error(`film: ${reply.error.code}`);
    return reply.value.done;
  };
  return async (step) => {
    if (step.do !== 'append') return send(step);
    for (let at = 0; at < step.bytes.byteLength; at += MAX_VIDEO_PIECE_BYTES) {
      const bytes = step.bytes.slice(at, at + MAX_VIDEO_PIECE_BYTES);
      await send({ do: 'append', bytes });
    }
    return true;
  };
}

/**
 * Saves the video that `makeFrames` draws; false where the person cancelled the dialog. The dialog comes
 * first, so that nobody waits for a video that then has no place.
 *
 * @throws When a frame or the file fails, or `signal` stops it; the unfinished file is then gone.
 */
export async function film(
  { format, name, lengthMs, widthPx, heightPx }: FilmWish,
  makeFrames: () => Frames,
  saves: Saves,
  signal: AbortSignal,
  onProgress: (share: number, leftMs: number | null) => void,
): Promise<boolean> {
  const step = saveSteps(saves);
  if (!(await step({ do: 'begin', kind: format, name }))) return false;
  const count = frameCountOf(lengthMs, FRAMES_PER_S);
  let writer: VideoWriter | null = null;
  let frames: Frames | null = null;
  try {
    writer = createVideoWriter(format, { widthPx, heightPx, fps: FRAMES_PER_S }, count, {
      append: async (bytes) => {
        await step({ do: 'append', bytes });
      },
      patch: async ({ offset, bytes }) => {
        await step({ do: 'patch', offset, bytes });
      },
    });
    frames = makeFrames();
    const { draw, isSame } = frames;
    const timeOf = (i: number): number => frameTimeMs(i, FRAMES_PER_S);
    const time = createTimeLeft(count, (i) => i === 0 || !isSame(timeOf(i - 1), timeOf(i)));
    // The first one waits for the map itself, which says nothing of the others.
    if (time.tries.length > 0) await draw(0, signal);
    for (const i of time.tries) {
      const from = performance.now();
      await draw(timeOf(i), signal);
      time.took(i, performance.now() - from, true);
      onProgress(0, time.leftMs());
    }
    for (let i = 0; i < count; i += 1) {
      signal.throwIfAborted();
      const from = performance.now();
      await writer.addFrame(await draw(timeOf(i), signal));
      time.took(i, performance.now() - from);
      onProgress((i + 1) / count, time.leftMs());
    }
    await writer.finish();
    signal.throwIfAborted();
    await step({ do: 'finish' });
    return true;
  } catch (error) {
    writer?.stop();
    // What failed first is what is told.
    await step({ do: 'abort' }).catch(() => false);
    throw error;
  } finally {
    frames?.destroy();
  }
}
