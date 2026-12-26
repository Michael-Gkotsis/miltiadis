/**
 * The packs of the library around the open one: opened when the view comes near, closed when it leaves
 * (M16 plan T03).
 *
 * @remarks
 * Owns: the rows of the library that can be drawn, which of them a person hid or has chosen to look at, opening
 * and closing the packs beside the open one, and leaving out one whose files do not answer.
 * Does not own: which are near (`near-packs.ts`), the open pack (`features/open-pack`), what is drawn
 * (`app/map-host`, `shared/map-adapter`) or the catalogue (main).
 * Runs in: Electron renderer.
 *
 * INVARIANT: a mount is taken off the map before it is closed, and the mount of the open pack is never
 * closed here: only main knows for certain which one that is, so it is asked to close a mount only if that is one
 * beside.
 * INVARIANT: one pack is opened at a time. A view that moves on meanwhile changes what is opened next.
 */
import type { Geodetic, ItemId } from '@miltiadis/domain';
import { createStore, type StoreApi } from 'zustand/vanilla';
import type { BesidePack, PackStore } from '@/entities/terrain-pack/index.ts';
import type { Api } from '@/shared/api/index.ts';
import { TooManyPacksError, type MapAdapter, type SeenGround } from '@/shared/map-adapter/index.ts';
import {
  isDrawable,
  isCloseUp,
  isLacking,
  leftOutOf,
  nearPacks,
  overviewFor,
  thinned,
  withRoomFor,
  type NearRequest,
  type RegionPack,
} from './near-packs.ts';

const EVERYWHERE = {
  minLonE7: -1_800_000_000,
  maxLonE7: 1_800_000_000,
  minLatE7: -900_000_000,
  maxLatE7: 900_000_000,
} as const;

/** What is known of the region. */
export interface RegionState {
  /** The packs of the library that can be drawn, by name. */
  readonly rows: readonly RegionPack[];
  /** The overviews of the library, by name; one of them lies under the packs. */
  readonly overviews: readonly RegionPack[];
  /** The ids of those that a person hid; the open pack is drawn all the same. */
  readonly hidden: ReadonlySet<string>;
  /** The one whose card shows. */
  readonly chosen: ItemId | null;
}

/** Which packs are to be joined with the open one, and for which place. */
export interface RegionJoin {
  /** Another pack; null for those that lie beside the open one. */
  readonly beside: ItemId | null;
  readonly round: Geodetic | null;
}

/** The region around the open pack. */
export interface Region {
  readonly store: StoreApi<RegionState>;
  /**
   * Draws the packs near the view of `map` for as long as the application runs. Call it once, and before the
   * map follows the pack store, so that a pack that gives way to another stays drawn beside it.
   */
  readonly follow: (map: Pick<MapAdapter, 'camera' | 'onMoveEnd'>) => void;
  /**
   * Draws the packs of `views` too, for pictures of other ground than the window shows. Resolves once they are on
   * the map, with the function that lets go of them.
   *
   * @throws `TooManyPacksError` when together they need more packs than are drawn at once. One view that alone shows
   *   more has the nearest of them, as the window has, and so have views of a whole region.
   */
  readonly cover: (views: readonly SeenGround[]) => Promise<() => void>;
  /** The packs that show in `view` and that `cover` has no room for when it is asked for this view alone. */
  readonly leftOut: (view: SeenGround) => readonly RegionPack[];
  readonly setHidden: (pack: RegionPack, isHidden: boolean) => void;
  readonly choose: (item: ItemId | null) => void;
  /** Asks for the packs of the region to be joined; whoever listens shows the way. */
  readonly join: (wish: RegionJoin) => void;
  readonly onJoin: (listener: (wish: RegionJoin) => void) => () => void;
  /** The files of the pack at this mount stopped answering: it is left out until the library changes. */
  readonly failed: (mountId: string) => void;
}

/** What the region needs. */
export interface RegionDeps {
  readonly api: Pick<Api, 'packs' | 'library' | 'settings'>;
  readonly packs: PackStore;
}

const HIDDEN = 'map.packs.hidden';
/** As many as the setting holds; the last ones that were hidden. */
const MOST_HIDDEN = 1000;

function createRegion({ api, packs }: RegionDeps): Region {
  const store = createStore<RegionState>()(() => ({
    rows: [],
    overviews: [],
    hidden: new Set(),
    chosen: null,
  }));
  let map: Parameters<Region['follow']>[0] | null = null;
  let without = new Set<ItemId>();
  let isWorking = false;
  const joiners = new Set<(wish: RegionJoin) => void>();
  let isAsked = false;
  let settled = Promise.resolve();
  const covered = new Set<readonly SeenGround[]>();

  const viewsOf = (on: NonNullable<typeof map>): readonly SeenGround[] => [
    on.camera.view(),
    ...[...covered].flat(),
  ];
  const wantedOverview = (): RegionPack | null => {
    if (packs.store.getState().pack === null || map === null) return null;
    const { overviews, hidden } = store.getState();
    const shown = overviews.filter(({ uid, item }) => !hidden.has(uid) && !without.has(item));
    return overviewFor(shown, viewsOf(map));
  };
  /** What the choice for `views` depends on; null without an open pack. */
  const requestFor = (views: readonly SeenGround[]): NearRequest | null => {
    const { pack, beside } = packs.store.getState();
    if (pack === null) return null;
    const { rows, hidden } = store.getState();
    return {
      rows: rows.filter(({ uid }) => !hidden.has(uid)),
      views,
      without,
      working: pack.manifest,
      drawn: new Set(beside.map(({ item }) => item)),
    };
  };
  const wanted = (): readonly RegionPack[] => {
    const request = map && requestFor([map.camera.view()]);
    if (request === null) return [];
    // By their ground alone: what the window has drawn so far must not count for more here.
    const asked = [...covered].flat();
    const near = (views: typeof asked) => nearPacks({ ...request, views, drawn: new Set() });
    const saved = withRoomFor(near(asked.filter(isCloseUp)), near(asked));
    return withRoomFor(saved, nearPacks(request));
  };
  /** Draws `open` beside the open pack, those that are wanted, in their order. */
  const draw = (open: readonly BesidePack[], rows: readonly RegionPack[]): void => {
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
      await Promise.all(far.map(({ mountId }) => api.packs.closeBeside(mountId)));
      return true;
    }
    const missing = rows.find(({ item }) => !beside.some((pack) => pack.item === item));
    if (missing === undefined) return stepOverview();
    const reply = await api.packs.openBeside(missing.item);
    if (!reply.ok) {
      without.add(missing.item);
      return true;
    }
    const opened = { item: missing.item, ...reply.value };
    const now = packs.store.getState();
    // The person opened this very pack, or closed all, while it was being opened here.
    if (now.pack === null) await api.packs.closeBeside(opened.mountId);
    else if (now.pack.mountId !== opened.mountId) draw([...now.beside, opened], wantedWith(opened));
    return true;
  }
  /** The same for the overview, which comes last: the packs are what the person looks for. */
  async function stepOverview(): Promise<boolean> {
    const { overview } = packs.store.getState();
    const next = wantedOverview();
    if (overview?.item === next?.item) return false;
    if (overview !== null) {
      packs.send({ kind: 'overview', overview: null });
      await api.packs.closeBeside(overview.mountId);
    }
    if (next === null) return true;
    const reply = await api.packs.openOverview(next.item);
    if (!reply.ok) without.add(next.item);
    else if (packs.store.getState().pack === null) await api.packs.closeBeside(reply.value.mountId);
    else packs.send({ kind: 'overview', overview: { item: next.item, ...reply.value } });
    return true;
  }
  /** What is wanted, with a pack that has just been opened: the view may have left it already. */
  const wantedWith = ({ item }: BesidePack): readonly RegionPack[] => {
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
    settled = work();
  };

  const readLibrary = async (): Promise<void> => {
    const found = await api.packs.intersecting(EVERYWHERE);
    if (!found.ok) return;
    without = new Set();
    const drawable = found.value.filter(isDrawable);
    const rows = drawable.filter(({ isOverview }) => !isOverview);
    store.setState(({ chosen }) => ({
      rows,
      overviews: drawable.filter(({ isOverview }) => isOverview),
      chosen: rows.some(({ item }) => item === chosen) ? chosen : null,
    }));
    update();
  };

  const start = async (): Promise<void> => {
    // First what is hidden, or it would be drawn for a moment.
    const stored = await api.settings.get(HIDDEN);
    if (stored.ok) store.setState({ hidden: new Set(stored.value) });
    api.library.subscribe(() => {
      void readLibrary();
    });
    await readLibrary();
  };

  let working = packs.store.getState().pack;
  packs.store.subscribe(({ pack, beside }, before) => {
    if (pack === working) return;
    if (pack === null) {
      // The store let go of all; nothing else knows their mounts.
      for (const { mountId } of [...before.beside, before.overview ?? []].flat()) {
        void api.packs.closeBeside(mountId);
      }
    }
    const previous = working && { ...working, sheets: before.sheets };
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
  async function keep(previous: BesidePack): Promise<void> {
    const reply = await api.packs.openBeside(previous.item);
    const { beside } = packs.store.getState();
    if (!beside.includes(previous)) {
      // It left the map meanwhile, unless it is the open pack again.
      const { pack } = packs.store.getState();
      if (reply.ok && pack?.mountId !== previous.mountId)
        await api.packs.closeBeside(previous.mountId);
      return;
    }
    const next = reply.ok ? [{ item: previous.item, ...reply.value }] : [];
    if (!reply.ok) without.add(previous.item);
    packs.send({
      kind: 'beside',
      packs: beside.flatMap((pack) => (pack === previous ? next : pack)),
    });
  }

  return {
    store,
    follow(followed) {
      map = followed;
      map.onMoveEnd(update);
      void start();
    },
    async cover(all) {
      const views = thinned(all, store.getState().rows);
      const letGo = (): void => {
        covered.delete(views);
        update();
      };
      covered.add(views);
      try {
        update();
        await settled;
        // Every view: one that was left out may show a pack that a crowded view beside it had no room for.
        const request = requestFor(all);
        if (request !== null && isLacking(request)) throw new TooManyPacksError();
      } catch (error) {
        letGo();
        throw error;
      }
      return letGo;
    },
    leftOut(view) {
      const request = requestFor([view]);
      return request === null ? [] : leftOutOf(request);
    },
    setHidden({ uid }, isHidden) {
      const hidden = new Set(store.getState().hidden);
      if (isHidden) hidden.add(uid);
      else hidden.delete(uid);
      store.setState({ hidden });
      void api.settings.set(HIDDEN, [...hidden].slice(-MOST_HIDDEN));
      update();
    },
    choose(item) {
      store.setState({ chosen: item });
    },
    join(wish) {
      for (const listener of joiners) listener(wish);
    },
    onJoin(listener) {
      joiners.add(listener);
      return () => joiners.delete(listener);
    },
    failed(mountId) {
      const { beside, overview } = packs.store.getState();
      const found = [...beside, ...(overview === null ? [] : [overview])].find(
        (pack) => pack.mountId === mountId,
      );
      if (found === undefined) return;
      without.add(found.item);
      update();
    },
  };
}

const regions = new WeakMap<PackStore, Region>();

/** The one region round the open pack of a store. */
export function regionOf(deps: RegionDeps): Region {
  let found = regions.get(deps.packs);
  if (found === undefined) {
    found = createRegion(deps);
    regions.set(deps.packs, found);
  }
  return found;
}
