/**
 * Saving out of the studio: what is asked for, how far it is and what came of it (M2 plan 1.11, T106).
 *
 * @remarks
 * Owns: the state of the window "Save", one file at a time, and stopping it.
 * Does not own: making the files (`film.ts`, `step-pictures.ts`, `take-picture.ts`), the window (`../ui`) or
 * the save dialog (main).
 * Runs in: Electron renderer.
 */
import type { SavedMapView, SavedVideo } from '@miltiadis/domain';
import { createStore, type StoreApi } from 'zustand/vanilla';
import { heldPoseOf } from '@/entities/map-project/index.ts';
import type { FileExport } from '@/shared/api/index.ts';
import { TooManyPacksError, viewFrom, type MapAdapter } from '@/shared/map-adapter/index.ts';
import { writableFormats, type VideoFormat } from '@/shared/video/index.ts';
import { dotsOf, FRAMES_PER_S, STAGE, type VideoHeight } from '../lib/video-size.ts';
import { film } from './film.ts';
import { createFrames, viewsOf, wordsAt, type Scene } from './frames.ts';
import { saveStepPictures } from './step-pictures.ts';
import type { Studio } from './studio.ts';
import { takePicture, type PictureFile } from './take-picture.ts';

/** The whole video, the moment that is shown, or a picture for each step. */
export type SavingWhat = 'film' | 'moment' | 'steps';

export interface SavingState {
  readonly isOpen: boolean;
  readonly what: SavingWhat;
  /** `too-many-packs`: it shows more of them than one map can draw. */
  readonly phase: 'choosing' | 'working' | 'saved' | 'failed' | 'too-many-packs';
  /** UNITS: 0 to 1. */
  readonly share: number;
  /** UNITS: ms. How long a video still takes; null while that is not known. */
  readonly leftMs: number | null;
}

export interface SavingWish {
  readonly heightPx: VideoHeight;
  /** Of a video. */
  readonly format: VideoFormat;
  /** Of a picture of the moment. */
  readonly file: PictureFile;
  /** What is proposed as the name of the file. */
  readonly name: string;
}

export interface SavingDeps {
  readonly studio: Studio;
  readonly mapNow: () => MapAdapter | null;
  readonly scene: Scene;
  readonly saves: FileExport;
}

export interface Saving {
  readonly store: StoreApi<SavingState>;
  readonly open: (what: SavingWhat) => void;
  readonly choose: (what: SavingWhat) => void;
  /** Closes the window, and stops what is being saved. */
  readonly close: () => void;
  /** Stops what is being saved and leaves the window open. */
  readonly stop: () => void;
  readonly save: (wish: SavingWish) => Promise<void>;
  /** Where the moment that is shown is seen from; null without a video. */
  readonly viewNow: () => SavedMapView | null;
  /** The formats that this computer can write a video of this height in. */
  readonly formatsAt: (heightPx: VideoHeight) => Promise<readonly VideoFormat[]>;
}

const CLOSED: SavingState = {
  isOpen: false,
  what: 'film',
  phase: 'choosing',
  share: 0,
  leftMs: null,
};

export function createSaving({ studio, mapNow, scene, saves }: SavingDeps): Saving {
  const { marksOf } = studio;
  const store = createStore<SavingState>()(() => CLOSED);
  let work: AbortController | null = null;

  /** Saves the moment that the studio shows; false where the person cancelled the dialog. */
  const saveMoment = async (
    map: MapAdapter,
    video: SavedVideo,
    { file, heightPx, name }: SavingWish,
    signal: AbortSignal,
  ): Promise<boolean> => {
    const moment = studio.moment();
    if (moment === null) return false;
    await scene.ready(moment);
    const size = dotsOf(video.shape, heightPx);
    const wish = {
      file,
      widthPx: size.widthPx,
      heightPx: size.heightPx,
      marks: {
        ...marksOf(video),
        words: wordsAt(video, moment),
        chart: scene.chartAt(moment),
      },
    };
    const seen = { pose: heldPoseOf(moment.view), size: STAGE[video.shape] };
    const bytes = await takePicture(map, scene.gridFor, wish, signal, seen);
    signal.throwIfAborted();
    const reply = await saves.saveFile(file === 'svg' ? 'svg' : 'png', name, bytes);
    if (!reply.ok) throw new Error(`saving: ${reply.error.code}`);
    return reply.value.saved;
  };

  const run = async (
    map: MapAdapter,
    video: SavedVideo,
    wish: SavingWish,
    signal: AbortSignal,
  ): Promise<boolean> => {
    const { name, format, heightPx } = wish;
    const makeFrames = () => createFrames(map, scene, video, heightPx, marksOf(video));
    const onProgress = (share: number, leftMs: number | null = null): void => {
      if (!signal.aborted) store.setState({ share, leftMs });
    };
    switch (store.getState().what) {
      case 'moment':
        return saveMoment(map, video, wish, signal);
      case 'steps':
        return saveStepPictures(video, name, makeFrames, saves, signal, onProgress);
      case 'film': {
        const { widthPx } = dotsOf(video.shape, heightPx);
        const asked = { format, name, lengthMs: video.lengthMs, widthPx, heightPx };
        return film(asked, makeFrames, saves, signal, onProgress);
      }
    }
  };
  /** With all that the video shows on the map until the file is there: the hidden map takes it from there. */
  const runHeld: typeof run = async (map, video, wish, signal) => {
    const seen = store.getState().what === 'moment' ? studio.moment()?.view : undefined;
    const held = scene.hold(() =>
      seen === undefined
        ? viewsOf(video, scene.placeOn)
        : [viewFrom(heldPoseOf(seen), STAGE[video.shape])],
    );
    try {
      await held.ready();
      signal.throwIfAborted();
      return await run(map, video, wish, signal);
    } finally {
      held.release();
    }
  };

  const giveUp = (): void => {
    work?.abort();
    work = null;
  };
  return {
    store,
    open(what) {
      // A save goes on until it is done or stopped.
      if (work !== null) return;
      studio.stop();
      store.setState({ ...CLOSED, isOpen: true, what });
    },
    choose(what) {
      if (work === null) store.setState({ what, phase: 'choosing' });
    },
    close() {
      giveUp();
      store.setState(CLOSED);
    },
    stop() {
      giveUp();
      store.setState({ phase: 'choosing', share: 0, leftMs: null });
    },
    async save(wish) {
      const [map, video] = [mapNow(), studio.video()];
      if (map === null || video === null || work !== null) return;
      const mine = new AbortController();
      work = mine;
      store.setState({ phase: 'working', share: 0, leftMs: null });
      const outcome = await runHeld(map, video, wish, mine.signal).then(
        (isSaved) => (isSaved ? 'saved' : 'choosing'),
        (error: unknown) => (error instanceof TooManyPacksError ? 'too-many-packs' : 'failed'),
      );
      // Stopped or closed meanwhile.
      if (work !== mine) return;
      work = null;
      store.setState({ phase: outcome });
    },
    viewNow: () => studio.moment()?.view ?? null,
    formatsAt(heightPx) {
      const video = studio.video();
      if (video === null) return Promise.resolve([]);
      return writableFormats({ ...dotsOf(video.shape, heightPx), fps: FRAMES_PER_S });
    },
  };
}
