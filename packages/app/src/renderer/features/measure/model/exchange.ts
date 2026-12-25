/**
 * Bringing drawings in from a file of another map program, and sending them out to one
 * (`docs/plans/map-finish.md` section 3).
 *
 * @remarks
 * Owns: what was read and waits for the planner's yes, why a file was refused, and putting what was chosen
 * on the map as one step of the undo.
 * Does not own: the dialogs for files (main), reading and writing them (a worker), or what a shape becomes
 * (`../lib/exchange.ts`).
 * Runs in: Electron renderer.
 */
import type { ExchangeFault, MapFeatures } from '@miltiadis/domain/exchange';
import { createStore, type StoreApi } from 'zustand/vanilla';
import type { DrawingFiles, FileExport } from '@/shared/api/index.ts';
import type { ExchangeFormat, readInWorker, writeInWorker } from '@/shared/worker-client/index.ts';
import { drawingFrom, featuresOf, type OutLook } from '../lib/exchange.ts';
import { PALETTE } from '../lib/paints.ts';
import type { DrawingsStore } from './drawings.ts';
import type { Measurement } from './measurement.ts';
import type { OwnType } from './own-types.ts';

/** Why nothing came of a file. */
export type ExchangeRefusal = ExchangeFault | 'no-kml' | 'empty' | 'not-read' | 'not-written';

/** What a file holds that can be drawn, before it is on the map. */
export interface BroughtIn {
  readonly file: string;
  /** Numbered by their place in the list, from 1. */
  readonly drawings: readonly Measurement[];
  readonly leftOut: MapFeatures['leftOut'];
  readonly hasHoles: boolean;
}

export type ExchangeWindow =
  | { readonly kind: 'preview'; readonly found: BroughtIn }
  | { readonly kind: 'refused'; readonly file: string; readonly why: ExchangeRefusal };

export interface ExchangeState {
  readonly window: ExchangeWindow | null;
  /** A file is being read or written. */
  readonly isBusy: boolean;
}

/** What it works with. */
export interface ExchangeDeps {
  /** The drawings of the map; null before there is a map, and then no action does anything. */
  readonly drawingsOf: () => Pick<DrawingsStore, 'store' | 'apply' | 'newId'> | null;
  /** Keeps the state before anything is brought in, to go back to; it is brought in all the same without. */
  readonly keepVersion: () => Promise<unknown>;
  readonly files: DrawingFiles;
  readonly saves: FileExport;
  readonly worker: { readonly read: typeof readInWorker; readonly write: typeof writeInWorker };
}

/** What a file that is sent out says of the project. */
export interface SentOut extends Pick<OutLook, 'nameOf' | 'noteOf'> {
  /** Also the name that is proposed for the file. */
  readonly title: string;
  readonly marking: string;
}

/** The actions. None rejects; one that is asked for while another runs is dropped. */
export interface DrawingExchange {
  readonly store: StoreApi<ExchangeState>;
  /** Asks for a file and shows what is in it. */
  readonly open: () => Promise<void>;
  /** Puts the drawings of the preview with these numbers on the map. */
  readonly accept: (ids: ReadonlySet<number>) => Promise<void>;
  readonly close: () => void;
  /** The planner's own type that `drawing` is of. */
  readonly typeOf: (drawing: Measurement) => OwnType | undefined;
  /** Asks where to save, and writes every drawing that is not hidden itself, also while its layer is off. */
  readonly send: (format: ExchangeFormat, about: SentOut) => Promise<void>;
}

/** Makes the exchange of the drawings of one map. */
export function createDrawingExchange({
  drawingsOf,
  keepVersion,
  files,
  saves,
  worker,
}: ExchangeDeps): DrawingExchange {
  const store = createStore<ExchangeState>()(() => ({ window: null, isBusy: false }));

  /** Runs one action, and shows the window that it ends with. */
  const act = async (work: () => Promise<ExchangeWindow | null>): Promise<void> => {
    if (store.getState().isBusy || drawingsOf() === null) return;
    store.setState({ isBusy: true, window: null });
    const window = await work();
    store.setState({ isBusy: false, window });
  };

  const read = async (): Promise<ExchangeWindow | null> => {
    const reply = await files.openFile();
    const refused = (file: string, why: ExchangeRefusal): ExchangeWindow => ({
      kind: 'refused',
      file,
      why,
    });
    if (!reply.ok) return refused('', 'not-read');
    const opened = reply.value;
    if (opened.outcome === 'cancelled') return null;
    const file = opened.name;
    if (opened.outcome === 'refused') return refused(file, opened.fault);
    const found = await worker.read(opened.bytes);
    if (!found.ok) return refused(file, found.error);
    const { features, leftOut, hasHoles } = found.value;
    const made: Measurement[] = [];
    for (const feature of features) {
      const drawing = drawingFrom(feature, made.length + 1, PALETTE);
      if (drawing !== null) made.push(drawing);
    }
    if (made.length === 0) return refused(file, 'empty');
    return { kind: 'preview', found: { file, drawings: made, leftOut, hasHoles } };
  };

  return {
    store,
    open: () => act(read),
    async accept(ids) {
      const { window } = store.getState();
      const drawings = drawingsOf();
      if (window?.kind !== 'preview' || drawings === null) return;
      const chosen = window.found.drawings.filter(({ id }) => ids.has(id));
      store.setState({ window: null });
      if (chosen.length === 0) return;
      store.setState({ isBusy: true });
      await keepVersion();
      store.setState({ isBusy: false });
      const first = drawings.newId(chosen.length);
      const made = chosen.map((drawing, i) => ({ ...drawing, id: first + i }));
      drawings.apply({
        recipe: ({ committed, ownTypes }) => ({ committed: [...committed, ...made], ownTypes }),
      });
    },
    close() {
      store.setState({ window: null });
    },
    typeOf: ({ typeId }) =>
      drawingsOf()
        ?.store.getState()
        .ownTypes.find(({ id }) => id === typeId),
    send: (format, { title, marking, ...look }) =>
      act(async () => {
        const { committed = [], groups = [] } = drawingsOf()?.store.getState() ?? {};
        const features = featuresOf(committed, groups, { palette: PALETTE, ...look });
        const failed = { kind: 'refused', file: title, why: 'not-written' } as const;
        try {
          const bytes = await worker.write(format, { title, marking, features });
          const reply = await saves.saveFile(format, title, bytes);
          return reply.ok ? null : failed;
        } catch {
          return failed;
        }
      }),
  };
}
