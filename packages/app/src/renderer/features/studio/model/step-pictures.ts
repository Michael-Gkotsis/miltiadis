/**
 * One picture for each step of a video, numbered, in one ZIP file (M2 plan 1.11, T106).
 *
 * @remarks
 * Owns: `saveStepPictures`: at which moments a picture is taken, their names, and writing them.
 * Does not own: a frame (`frames.ts`), the format (`../lib/stored-zip.ts`) or the disk (`export:video`).
 * Runs in: Electron renderer.
 */
import type { SavedVideo } from '@miltiadis/domain';
import { createStoredZip } from '../lib/stored-zip.ts';
import { saveSteps, type Saves } from './film.ts';
import type { Frames } from './frames.ts';

/** The start of `video`, and the moment at which each step has ended, each once. */
export const picturedMoments = ({ steps }: Pick<SavedVideo, 'steps'>): readonly number[] =>
  [...new Set([0, ...steps.map(({ startMs, lengthMs }) => startMs + lengthMs)])].sort(
    (a, b) => a - b,
  );

/**
 * Saves the pictures; false where the person cancelled the dialog.
 *
 * @throws When a picture or the file fails, or `signal` stops it; the unfinished file is then gone.
 */
export async function saveStepPictures(
  video: SavedVideo,
  name: string,
  makeFrames: () => Frames,
  saves: Saves,
  signal: AbortSignal,
  onShare: (share: number) => void,
): Promise<boolean> {
  const step = saveSteps(saves);
  if (!(await step({ do: 'begin', kind: 'zip', name }))) return false;
  const moments = picturedMoments(video);
  const zip = createStoredZip();
  let frames: Frames | null = null;
  try {
    frames = makeFrames();
    for (const [i, atMs] of moments.entries()) {
      signal.throwIfAborted();
      const canvas = await frames.draw(atMs, signal);
      const png = new Uint8Array(
        await (await canvas.convertToBlob({ type: 'image/png' })).arrayBuffer(),
      );
      for (const piece of zip.add(`${String(i + 1).padStart(3, '0')}.png`, png)) {
        await step({ do: 'append', bytes: piece });
      }
      onShare((i + 1) / moments.length);
    }
    await step({ do: 'append', bytes: zip.end() });
    signal.throwIfAborted();
    await step({ do: 'finish' });
    return true;
  } catch (error) {
    // What failed first is what is told.
    await step({ do: 'abort' }).catch(() => false);
    throw error;
  } finally {
    frames?.destroy();
  }
}
