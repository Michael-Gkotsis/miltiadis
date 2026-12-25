/**
 * Makes a video from pictures, frame by frame, in the page's own encoder (M2 plan 1.11).
 *
 * @remarks
 * Owns: the choice of codec, level and bit rate, the pace at which frames are taken, and the pieces in
 * which the file is handed on.
 * Does not own: the pictures (the caller draws them), the file formats (`webm.ts`, `mp4.ts`) or the
 * place on disk (`export:video`).
 * Runs in: Electron renderer.
 *
 * The caller waits for each `addFrame`, so a slow machine takes longer and no frame is left out.
 */
import { colorsOf, joined, type Patch, type VideoFile, type VideoTrack } from './container.ts';
import { createMp4 } from './mp4.ts';
import { createWebm } from './webm.ts';

/** VP9 in WebM, or H.264 in MP4. */
export type VideoFormat = 'webm' | 'mp4';

export interface VideoSize {
  /** Even, as both codecs keep colours for two by two pixels. */
  readonly widthPx: number;
  readonly heightPx: number;
  /** 24, 25, 30, 50 or 60. */
  readonly fps: number;
}

/** Where the file goes. A call that rejects ends the video. */
export interface VideoOutput {
  append(bytes: Uint8Array<ArrayBuffer>): Promise<void>;
  patch(patch: Patch): Promise<void>;
}

export interface VideoWriter {
  /** Takes the next frame; resolves when there is room for another. */
  addFrame(picture: CanvasImageSource): Promise<void>;
  /** Writes the end of the file, after the last of the frames. */
  finish(): Promise<void>;
  /** Stops at once; what was written is the caller's to remove. */
  stop(): void;
}

/** Frames that wait for the encoder; more would only hold memory (8 MB each in full HD). */
const MAX_WAITING = 4;
/** A player jumps to a key frame, so there is one every two seconds. */
const KEY_EVERY_S = 2;
/** UNITS: bytes. What is gathered before it is sent to main. */
const PIECE_BYTES = 1024 * 1024;

/** The levels of both codecs: the pixels a second each allows, VP9's number and H.264's. */
const LEVELS = [
  { pixelsPerS: 1920 * 1088 * 30, vp9: '40', avc: '28' },
  { pixelsPerS: 1920 * 1088 * 60, vp9: '41', avc: '2a' },
  { pixelsPerS: 3840 * 2160 * 30, vp9: '50', avc: '33' },
  { pixelsPerS: 3840 * 2160 * 60, vp9: '51', avc: '34' },
] as const;

/** The largest video there is a level for. */
export const MAX_PIXELS_PER_S: number = LEVELS[3].pixelsPerS;

/** What the encoder is asked for; throws for a size above the largest level. */
export function encoderConfigOf(
  format: VideoFormat,
  { widthPx, heightPx, fps }: VideoSize,
): VideoEncoderConfig {
  const pixelsPerS = widthPx * heightPx * fps;
  const level = LEVELS.find((one) => pixelsPerS <= one.pixelsPerS);
  if (level === undefined) throw new Error('no level for a video of this size');
  // Bits for each pixel: a map is fine lines all over, so it takes more than a film does.
  const [codec, bitsPerPixel] =
    format === 'webm' ? [`vp09.00.${level.vp9}.08`, 0.1] : [`avc1.6400${level.avc}`, 0.15];
  return {
    codec,
    width: widthPx,
    height: heightPx,
    framerate: fps,
    bitrate: Math.round(pixelsPerS * bitsPerPixel),
    latencyMode: 'quality',
    // The encoders that come with the application, the same on every machine.
    hardwareAcceleration: 'prefer-software',
    ...(format === 'mp4' ? { avc: { format: 'avc' as const } } : {}),
  };
}

/** The formats that this machine can write in `size`. */
export async function writableFormats(size: VideoSize): Promise<readonly VideoFormat[]> {
  const asked = (['webm', 'mp4'] as const).map(async (format) => {
    const { supported } = await VideoEncoder.isConfigSupported(encoderConfigOf(format, size));
    return supported === true ? [format] : [];
  });
  return (await Promise.all(asked)).flat();
}

/** Starts a video of `frameCount` frames. */
export function createVideoWriter(
  format: VideoFormat,
  size: VideoSize,
  frameCount: number,
  output: VideoOutput,
): VideoWriter {
  const { widthPx, heightPx, fps } = size;
  let file: VideoFile | null = null;
  let failure: Error | null = null;
  let taken = 0;
  let encoded = 0;
  let pieces: Uint8Array[] = [];
  let sent: Promise<void> = Promise.resolve();
  /** Ends the wait for room, when the encoder took a frame or can take no more. */
  let wake = (): void => undefined;

  const usOf = (index: number): number => Math.round((index * 1_000_000) / fps);
  const fail = (error: unknown): void => {
    failure ??= error instanceof Error ? error : new Error(String(error));
    wake();
  };
  const send = (): void => {
    const bytes = joined(pieces);
    pieces = [];
    if (bytes.byteLength === 0) return;
    sent = sent.then(() => output.append(bytes)).catch(fail);
  };
  const write = (bytes: Uint8Array): void => {
    pieces.push(bytes);
    if (pieces.reduce((sum, { byteLength }) => sum + byteLength, 0) >= PIECE_BYTES) send();
  };
  const begin = (config: VideoDecoderConfig | undefined): VideoFile => {
    const { description } = config ?? {};
    const track: VideoTrack = {
      widthPx,
      heightPx,
      fps,
      frameCount,
      description:
        description === undefined
          ? null
          : ArrayBuffer.isView(description)
            ? new Uint8Array(description.buffer, description.byteOffset, description.byteLength)
            : new Uint8Array(description),
      colors: colorsOf(config?.colorSpace),
    };
    const made = format === 'webm' ? createWebm(track) : createMp4(track);
    write(made.start());
    return made;
  };
  const encoder = new VideoEncoder({
    output(chunk, metadata) {
      try {
        if (chunk.timestamp !== usOf(encoded)) throw new Error('the frames came out of order');
        encoded += 1;
        file ??= begin(metadata?.decoderConfig);
        const bytes = new Uint8Array(chunk.byteLength);
        chunk.copyTo(bytes);
        write(file.add({ bytes, isKey: chunk.type === 'key' }));
      } catch (error) {
        fail(error);
      }
    },
    error: fail,
  });
  encoder.configure(encoderConfigOf(format, size));
  encoder.ondequeue = () => {
    wake();
  };
  /** Throws what went wrong since the last call, wherever it did. */
  const check = (): void => {
    if (failure !== null) throw failure;
  };

  return {
    async addFrame(picture) {
      check();
      const frame = new VideoFrame(picture, { timestamp: usOf(taken) });
      encoder.encode(frame, { keyFrame: taken % (fps * KEY_EVERY_S) === 0 });
      frame.close();
      taken += 1;
      // The disk, then the encoder: neither gets far behind.
      await sent;
      while (failure === null && encoder.encodeQueueSize > MAX_WAITING) {
        await new Promise<void>((resolve) => {
          wake = resolve;
        });
      }
      check();
    },
    async finish() {
      check();
      await encoder.flush();
      check();
      encoder.close();
      if (file === null || encoded !== frameCount) throw new Error('frames are missing');
      const { tail, patches } = file.finish();
      write(tail);
      send();
      await sent;
      check();
      for (const patch of patches) await output.patch(patch);
    },
    stop() {
      if (encoder.state !== 'closed') encoder.close();
    },
  };
}
