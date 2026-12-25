/**
 * The packs of the library around the open one: opened when the view comes near, closed when it leaves
 * (M16 plan T03).
 *
 * @remarks
 * Owns: the rows of the library that can be drawn, opening and closing the packs beside the open one, and
 * leaving out one whose files do not answer.
 * Does not own: which are near (`near-packs.ts`), the open pack (`features/open-pack`), what is drawn
 * (`app/map-host`, `shared/map-adapter`) or the catalogue (main).
 * Runs in: Electron renderer.
 *
 * INVARIANT: a mount is taken off the map before it is closed, and the mount of the open pack is never
 * closed here.
 * INVARIANT: one pack is opened at a time. A view that moves on meanwhile changes what is opened next.
 */
import type { ItemId } from '@miltiadis/domain';
import { createStore, type StoreApi } from 'zustand/vanilla';
import type { OpenPack, PackStore } from '@/entities/terrain-pack/index.ts';
import type { Api } from '@/shared/api/index.ts';
import type { MapAdapter } from '@/shared/map-adapter/index.ts';
import { isDrawable, nearPacks, type RegionPack } from './near-packs.ts';

const EVERYWHERE = {
  ...{ minLonE7: -1_800_000_000, maxLonE7: 1_800_000_000 },
  ...{ minLatE7: -900_000_000, maxLatE7: 900_000_000 },
} as const;

/** What is known of the region. */
export interface RegionState {
  /** The packs of the library that can be drawn, by name. */
  readonly rows: readonly RegionPack[];
}

/** The region around the open pack. */
export interface Region {
  readonly store: StoreApi<RegionState>;
  /** The files of the pack at this mount stopped answering: it is left out until the library changes. */
  readonly failed: (mountId: string) => void;
}

/** What the region needs. */
export interface RegionDeps {
  readonly api: Pick<Api, 'packs' | 'library'>;
  readonly packs: PackStore;
  readonly map: Pick<MapAdapter, 'camera' | 'onMoveEnd'>;
}

/**
 * Follows the view, the open pack and the library for as long as the application runs. Call it before the map
 * follows the pack store, so that a pack that gives way to another stays drawn beside it.
 */
export function followRegion({ api, packs, map }: RegionDeps): Region {
  const store = createStore<RegionState>()(() => ({ rows: [] }));
  let without = new Set<ItemId>();
  let isWorking = false;
  let isAsked = false;

  const wanted = (): readonly RegionPack[] => {
    const { pack, beside } = packs.store.getState();
    if (pack === null) return [];
    return nearPacks({
      ...{ rows: store.getState().rows, view: map.camera.view(), without },
      working: pack.manifest,
      drawn: new Set(beside.map(({ item }) => item)),
    });
  };
  /** Draws `open` beside the open pack, those that are wanted, in their order. */
  const draw = (open: readonly OpenPack[], rows: readonly RegionPack[]): void => {
    const next = rows.flatMap(({ item }) => open.find((pack) => pack.item === item) ?? []);
    const { beside } = packs.store.getState();
    if (next.length === beside.length && next.every((pack, i) => pack === beside[i])) return;
    packs.send({ kind: 'beside', packs: next });
  };

  /** One step towards what is wanted; false when there is none left to take. */
  async function step(): Promise<boolean> {
    const rows = wanted();
    const { beside } = packs.store.getState();
    const far = beside.filter(({ item }) => !rows.some((row) => row.item === item));
    draw(beside, rows);
    if (far.length > 0) {
      await Promise.all(far.map(({ mountId }) => api.packs.close(mountId)));
      return true;
    }
    const missing = rows.find(({ item }) => !beside.some((pack) => pack.item === item));
    if (missing === undefined) return false;
    const reply = await api.packs.openBeside(missing.item);
    if (!reply.ok) {
      without.add(missing.item);
      return true;
    }
    const opened = { item: missing.item, ...reply.value };
    const now = packs.store.getState();
    // The person opened this very pack, or closed all, while it was being opened here.
    if (now.pack === null) await api.packs.close(opened.mountId);
    else if (now.pack.mountId !== opened.mountId) draw([...now.beside, opened], wantedWith(opened));
    return true;
  }
  /** What is wanted, with a pack that has just been opened: the view may have left it already. */
  const wantedWith = ({ item }: OpenPack): readonly RegionPack[] => {
    const rows = wanted();
    const own = store.getState().rows.filter((row) => row.item === item);
    return rows.some((row) => row.item === item) ? rows : [...rows, ...own];
  };

  async function work(): Promise<void> {
    try {
      while (isAsked) {
        isAsked = false;
        while (await step());
      }
    } finally {
      // In the same turn as the last look at `isAsked`, so that no request falls between.
      isWorking = false;
    }
  }
  const update = (): void => {
    isAsked = true;
    if (isWorking) return;
    isWorking = true;
    void work();
  };

  const readLibrary = async (): Promise<void> => {
    const found = await api.packs.intersecting(EVERYWHERE);
    if (!found.ok) return;
    without = new Set();
    store.setState({ rows: found.value.filter(isDrawable) });
    update();
  };

  let working = packs.store.getState().pack;
  packs.store.subscribe(({ pack, beside }) => {
    if (pack === working) return;
    const previous = working;
    working = pack;
    // The one that gives way is drawn on, from the mount that it has, and then opened again as one beside.
    if (previous !== null && pack !== null && previous.mountId !== pack.mountId) {
      draw([...beside, previous], wanted());
      const isDrawn = packs.store.getState().beside.includes(previous);
      if (isDrawn) void keep(previous);
    }
    update();
  });
  /** Tells the core that the pack is no longer the open one. */
  async function keep(previous: OpenPack): Promise<void> {
    const reply = await api.packs.openBeside(previous.item);
    const { beside } = packs.store.getState();
    if (!beside.includes(previous)) {
      // It left the map meanwhile, unless it is the open pack again.
      const { pack } = packs.store.getState();
      if (reply.ok && pack?.mountId !== previous.mountId) await api.packs.close(previous.mountId);
      return;
    }
    const next = reply.ok ? [{ item: previous.item, ...reply.value }] : [];
    if (!reply.ok) without.add(previous.item);
    packs.send({
      kind: 'beside',
      packs: beside.flatMap((pack) => (pack === previous ? next : pack)),
    });
  }
  map.onMoveEnd(update);
  api.library.subscribe(() => {
    void readLibrary();
  });
  void readLibrary();

  return {
    store,
    failed(mountId) {
      const found = packs.store.getState().beside.find((pack) => pack.mountId === mountId);
      if (found === undefined) return;
      without.add(found.item);
      update();
    },
  };
}
