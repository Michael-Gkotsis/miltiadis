/**
 * Saving a video: every frame drawn, encoded and written (M2 plan 1.11, T106; ADR-0080).
 *
 * @remarks
 * Owns: `film`: asking where to save, the order of the frames, how far it is, and giving up without leaving a
 * part of a file.
 * Does not own: a frame (`frames.ts`), the encoder (`shared/video`), or the dialog and the disk
 * (`export:video`).
 * Runs in: Electron renderer.
 */
import { frameCountOf, frameTimeMs } from '@miltiadis/domain';
import type { FileExport } from '@/shared/api/index.ts';
import { createVideoWriter, type VideoFormat } from '@/shared/video/index.ts';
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

/**
 * Does one step on the disk.
 *
 * @throws When main could not.
 */
export async function savedStep(
  saves: Saves,
  what: Parameters<Saves['video']>[0],
): Promise<boolean> {
  const reply = await saves.video(what);
  if (!reply.ok) throw new Error(`film: ${reply.error.code}`);
  return reply.value.done;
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
  onShare: (share: number) => void,
): Promise<boolean> {
  if (!(await savedStep(saves, { do: 'begin', kind: format, name }))) return false;
  const count = frameCountOf(lengthMs, FRAMES_PER_S);
  const writer = createVideoWriter(format, { widthPx, heightPx, fps: FRAMES_PER_S }, count, {
    append: async (bytes) => {
      await savedStep(saves, { do: 'append', bytes });
    },
    patch: async ({ offset, bytes }) => {
      await savedStep(saves, { do: 'patch', offset, bytes });
    },
  });
  let frames: Frames | null = null;
  try {
    frames = makeFrames();
    for (let i = 0; i < count; i += 1) {
      signal.throwIfAborted();
      await writer.addFrame(await frames.draw(frameTimeMs(i, FRAMES_PER_S), signal));
      onShare((i + 1) / count);
    }
    await writer.finish();
    await savedStep(saves, { do: 'finish' });
    return true;
  } catch (error) {
    writer.stop();
    // What failed first is what is told.
    await saves.video({ do: 'abort' });
    throw error;
  } finally {
    frames?.destroy();
  }
}
