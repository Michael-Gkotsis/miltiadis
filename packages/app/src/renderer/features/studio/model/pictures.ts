/**
 * Saving pictures of the map in the window: what is asked for, how far it is and what came of it.
 *
 * @remarks
 * Owns: the state of the window "Save a picture of the map", one picture at a time, and stopping it.
 * Does not own: making the picture (`take-picture.ts`), the window (`../ui`) or the save dialog (main).
 * Runs in: Electron renderer.
 */
import { createStore, type StoreApi } from 'zustand/vanilla';
import type { FileExport } from '@/shared/api/index.ts';
import { viewFrom, type MapAdapter } from '@/shared/map-adapter/index.ts';
import type { Scene } from './frames.ts';
import { seenNow, takePicture, type OverlaysFor, type PictureWish } from './take-picture.ts';

export interface PicturesState {
  readonly isOpen: boolean;
  /** Read as the window opens: a tilted map has no SVG. */
  readonly isTilted: boolean;
  readonly isBusy: boolean;
  readonly hasFailed: boolean;
}

export interface PicturesDeps {
  readonly mapNow: () => MapAdapter | null;
  /** What a picture has of its own: the grid for its view, and the drawings in the colours of pictures. */
  readonly overlaysFor: OverlaysFor;
  /** Holds what is worked out for a view alone, for that of the picture. */
  readonly hold: Scene['hold'];
  /** Whose data the map shows. */
  readonly creditsNow: () => readonly string[];
  /** The marking of what the map shows; null for none. */
  readonly markingNow: () => string | null;
  readonly saves: Pick<FileExport, 'saveFile'>;
}

/** The credits and the marking are not asked for: they are always there. Words and a profile belong to a video. */
export interface PictureAsked extends Omit<PictureWish, 'marks'> {
  readonly marks: Omit<PictureWish['marks'], 'credits' | 'marking' | 'words' | 'chart'>;
}

export interface Pictures {
  readonly store: StoreApi<PicturesState>;
  /** The marking that a picture would carry now. */
  readonly marking: () => string | null;
  /** Opens the window; nothing without a map. */
  readonly open: () => void;
  /** Closes it, and stops a picture that is being drawn. */
  readonly close: () => void;
  /** Draws, asks where to save, and closes the window once the file is there. `name` is proposed. */
  readonly save: (asked: PictureAsked, name: string) => Promise<void>;
}

const CLOSED: PicturesState = {
  isOpen: false,
  isTilted: false,
  isBusy: false,
  hasFailed: false,
};

export function createPictures(deps: PicturesDeps): Pictures {
  const { mapNow, overlaysFor, hold, creditsNow, markingNow, saves } = deps;
  const store = createStore<PicturesState>()(() => CLOSED);
  let work: AbortController | null = null;
  const close = (): void => {
    work?.abort();
    work = null;
    store.setState(CLOSED);
  };
  return {
    store,
    marking: markingNow,
    open() {
      const map = mapNow();
      if (map === null) return;
      store.setState({ ...CLOSED, isOpen: true, isTilted: map.camera.view().pitchDeg !== 0 });
    },
    close,
    async save({ marks, ...asked }, name) {
      const map = mapNow();
      if (map === null || work !== null) return;
      const mine = new AbortController();
      work = mine;
      store.setState({ isBusy: true, hasFailed: false });
      const seen = seenNow(map, asked);
      // A picture of another shape shows ground beside that of the window.
      const held = hold(() => [viewFrom(seen.pose, seen.size)]);
      const outcome = await held
        .ready()
        .then(() => {
          mine.signal.throwIfAborted();
          // Only now: packs beside the open one may have come, with sources of their own.
          const present = { ...marks, credits: creditsNow(), marking: markingNow() };
          return takePicture(map, overlaysFor, { ...asked, marks: present }, mine.signal, seen);
        })
        .then(async (bytes) => {
          if (mine.signal.aborted) return 'stopped';
          const reply = await saves.saveFile(asked.file === 'svg' ? 'svg' : 'png', name, bytes);
          if (!reply.ok) return 'failed';
          return reply.value.saved ? 'saved' : 'cancelled';
        })
        .catch(() => 'failed' as const);
      held.release();
      // Closed meanwhile, or opened again for another one.
      if (work !== mine) return;
      work = null;
      if (outcome === 'saved') store.setState(CLOSED);
      else store.setState({ isBusy: false, hasFailed: outcome === 'failed' });
    },
  };
}
