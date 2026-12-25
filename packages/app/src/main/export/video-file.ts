/**
 * Writes a video in pieces while the page makes it, where the planner says (M2 plan, T102).
 *
 * @remarks
 * Owns: the one video that is being written, its unfinished file beside the target, and the order of
 * the steps.
 * Does not own: the save dialog (the composition root passes it), the name (`save-file.ts`) or what is
 * in the video (`renderer/shared/video`).
 * Runs in: Electron main.
 *
 * SECURITY: the bytes come from the renderer and the place from the person, in a dialog of main. The
 * renderer never learns the place. Pieces go to the end or over what was written, never past it, so no
 * request makes a file larger than what was sent, and a file whose start is no video is refused.
 */
import { rmSync } from 'node:fs';
import { rm, type FileHandle } from 'node:fs/promises';
import type { VideoKind, VideoSaveStep } from '../../ipc-contract/export.ts';
import { diskSteps } from '../projects/disk-steps.ts';
import { openBeside } from './beside.ts';
import { fileNameOf } from './save-file.ts';

export interface VideoSaverDeps {
  /** Asks the person where to save; `null` when they cancel. */
  readonly chooseTarget: (suggestedName: string, kind: VideoKind) => Promise<string | null>;
}

export interface VideoSaver {
  /**
   * Does one step and answers whether it was done; false for a `begin` that was cancelled.
   *
   * @throws The file system's error, or an error for a step out of order. The unfinished file is then
   * gone.
   */
  readonly take: (step: VideoSaveStep) => Promise<boolean>;
  /** Deletes the unfinished file at once: for the end of the application. */
  readonly dropNow: () => void;
}

interface OpenVideo {
  readonly id: number;
  readonly file: FileHandle;
  readonly kind: VideoKind;
  readonly target: string;
  readonly unfinished: string;
  /** UNITS: bytes. */
  size: number;
}

/** How a file of each kind starts: the EBML header, the type box of an MP4, the first file of a ZIP. */
const STARTS: Readonly<
  Record<VideoKind, { readonly at: number; readonly magic: readonly number[] }>
> = {
  webm: { at: 0, magic: [0x1a, 0x45, 0xdf, 0xa3] },
  mp4: { at: 4, magic: [0x66, 0x74, 0x79, 0x70] },
  zip: { at: 0, magic: [0x50, 0x4b, 0x03, 0x04] },
};

function startsAs(kind: VideoKind, bytes: Uint8Array): boolean {
  const { at, magic } = STARTS[kind];
  return magic.every((byte, i) => bytes[at + i] === byte);
}

/** Makes the writer; it holds at most one video. */
export function createVideoSaver({ chooseTarget }: VideoSaverDeps): VideoSaver {
  let current: OpenVideo | null = null;
  let last: Promise<unknown> = Promise.resolve();

  const drop = async (): Promise<void> => {
    const video = current;
    current = null;
    if (video === null) return;
    await video.file.close().catch(() => undefined);
    await rm(video.unfinished, { force: true });
  };
  const begin = async (id: number, kind: VideoKind, name: string): Promise<boolean> => {
    await drop();
    const target = await chooseTarget(fileNameOf(name, kind), kind);
    if (target === null) return false;
    // Beside the target, so that the last step is a rename on one disk.
    const { file, path } = await openBeside(target);
    current = { id, file, kind, target, unfinished: path, size: 0 };
    return true;
  };
  const write = async (video: OpenVideo, bytes: Uint8Array, offset: number): Promise<void> => {
    let done = 0;
    while (done < bytes.byteLength) {
      const left = bytes.byteLength - done;
      done += (await video.file.write(bytes, done, left, offset + done)).bytesWritten;
    }
    video.size = Math.max(video.size, offset + done);
  };
  const run = async (step: VideoSaveStep): Promise<boolean> => {
    if (step.do === 'begin') return begin(step.id, step.kind, step.name);
    const video = current;
    // What comes late of a file that was given up does nothing to the one after it.
    if (step.do === 'abort' && video?.id !== step.id) return true;
    if (video?.id !== step.id) throw new Error('no video is being saved');
    if (step.do === 'abort') {
      await drop();
      return true;
    }
    if (step.do === 'append') {
      if (video.size === 0 && !startsAs(video.kind, step.bytes)) throw new Error('not a video');
      await write(video, step.bytes, video.size);
      return true;
    }
    if (step.do === 'patch') {
      if (step.offset + step.bytes.byteLength > video.size) throw new Error('past the end');
      await write(video, step.bytes, step.offset);
      return true;
    }
    if (video.size === 0) throw new Error('nothing was written');
    await video.file.sync();
    await video.file.close();
    await diskSteps.rename(video.unfinished, video.target);
    current = null;
    return true;
  };

  return {
    take(step) {
      // One after the other, whatever the page does not wait for.
      const next = last.then(async () => {
        try {
          return await run(step);
        } catch (error) {
          if (current?.id === step.id) await drop();
          throw error;
        }
      });
      last = next.catch(() => undefined);
      return next;
    },
    dropNow() {
      const video = current;
      current = null;
      if (video !== null) rmSync(video.unfinished, { force: true });
    },
  };
}
