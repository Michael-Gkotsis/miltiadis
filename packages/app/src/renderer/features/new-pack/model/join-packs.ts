/**
 * Joining packs of the library into a new one (M16 plan T11).
 *
 * @remarks
 * Owns: the state of the dialog "Join packs", the area it starts with, how much of it has no heights, and the
 * calls to main.
 * Does not own: which packs there are (`features/region-packs`), joining and the estimate (main), opening the
 * finished pack (`features/open-pack`) or showing anything (`../ui/join-dialog.tsx`).
 * Runs in: Electron renderer.
 *
 * INVARIANT: as with a new pack, a build belongs to the model: closing the dialog leaves it running.
 */
import type { ItemId } from '@miltiadis/domain';
import { createStore, type StoreApi } from 'zustand/vanilla';
import type { JoinPacks, NewPack } from '@/shared/api/index.ts';
import { newestOnly } from '@/shared/lib/index.ts';
import { around, fitting, fittingRound, keptView, overlaps, type Box } from './area.ts';
import { PICTURE_WIDTH, type Picture } from './files.ts';
import { answerOf, withStep, type Build } from './new-pack.ts';

/** A pack that can be joined. */
export interface JoinablePack {
  readonly item: ItemId;
  readonly name: string;
  readonly box: Box;
}

/** What the dialog starts with. */
export interface JoinWish {
  readonly packs: readonly JoinablePack[];
  /** The pack that is worked in. */
  readonly open: ItemId;
  /** The pack to join it with; null for those that lie beside it. */
  readonly beside: ItemId | null;
  /** The place that the new pack is wanted for: longitude and latitude. */
  readonly round: readonly [number, number] | null;
}

type Look = Extract<Awaited<ReturnType<JoinPacks['lookAtJoin']>>, { ok: true }>['value'];

export interface JoinState {
  readonly isOpen: boolean;
  readonly packs: readonly JoinablePack[];
  readonly name: string;
  readonly view: Box | null;
  readonly area: Box | null;
  readonly picture: Picture | null;
  /** Of the area as it was last asked; null until the first answer. */
  readonly estimate: Pick<Look, 'size' | 'freeBytes'> | null;
  readonly build: Build | null;
}

export interface JoinModel {
  readonly store: StoreApi<JoinState>;
  /** Shows the dialog for `wish`, or how the build stands that runs or has ended. */
  readonly show: (wish: JoinWish) => void;
  /** Shows the dialog where it was left. */
  readonly reopen: () => void;
  /** Closes the dialog; a build that runs goes on. */
  readonly hide: () => void;
  readonly setName: (name: string) => void;
  /** Moves the frame; with `isDone` main is asked what a pack of it would be. */
  readonly setArea: (area: Box, isDone: boolean) => void;
  readonly join: () => Promise<void>;
  /** Goes from a build that failed to the area. */
  readonly back: () => void;
  readonly stop: () => Promise<void>;
  /** Follows the progress that main tells; returns the stop. */
  readonly connect: () => () => void;
}

export interface JoinDeps {
  readonly api: JoinPacks & Pick<NewPack, 'cancel' | 'onProgress'>;
  /** Milliseconds of a clock that only goes forward. */
  readonly now: () => number;
  /** The first name of a pack joined from these. */
  readonly nameFor: (names: readonly string[]) => string;
}

/** The most packs that main takes at once. */
const MOST_PACKS = 64;
/** UNITS: degrees, some 100 m. Packs whose edges are nearer lie beside each other. */
const TOUCHING = 0.001;

const START: JoinState = {
  isOpen: false,
  packs: [],
  name: '',
  view: null,
  area: null,
  picture: null,
  estimate: null,
  build: null,
};

/** The area that the dialog starts with. */
function firstArea({ packs, open, beside, round }: JoinWish): Box | null {
  const own = packs.find(({ item }) => item === open);
  if (own === undefined) return null;
  const [west, south, east, north] = own.box;
  const near: Box = [west - TOUCHING, south - TOUCHING, east + TOUCHING, north + TOUCHING];
  const others = packs.filter(({ item, box }) =>
    beside === null ? overlaps(box, near) : item === beside,
  );
  const all = around([own.box, ...others.map(({ box }) => box)]) ?? own.box;
  return round === null ? fitting(all) : fittingRound(all, round);
}

/** How much of `area` has no heights in the picture, from 0 to 1; null while there is no picture. */
export function blankShare({ picture, area }: Pick<JoinState, 'picture' | 'area'>): number | null {
  if (picture === null || area === null || picture.width === 0) return null;
  const { width, height, rgba, view } = picture;
  const [left, bottom, right, top] = view;
  let [all, blank] = [0, 0];
  for (let y = 0; y < height; y += 1) {
    const lat = top - ((y + 0.5) / height) * (top - bottom);
    if (lat < area[1] || lat > area[3]) continue;
    for (let x = 0; x < width; x += 1) {
      const lon = left + ((x + 0.5) / width) * (right - left);
      if (lon < area[0] || lon > area[2]) continue;
      all += 1;
      if (rgba[(y * width + x) * 4 + 3] === 0) blank += 1;
    }
  }
  return all === 0 ? null : blank / all;
}

/** UNITS: square degrees that two boxes share. */
const shared = (a: Box, b: Box): number =>
  Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) *
  Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));

/** The packs that the new one is joined from, those with the most ground in it first. */
export const usedOf = ({ packs, estimate, area }: JoinState): readonly JoinablePack[] =>
  packs
    .filter(({ item }) => estimate?.size?.used.includes(item) === true)
    .sort((a, b) => (area === null ? 0 : shared(b.box, area) - shared(a.box, area)));

/** Whether everything that joining needs is there. */
export const canJoin = (state: JoinState): boolean =>
  state.name.trim() !== '' && state.area !== null && usedOf(state).length > 1;

/** Makes the one model of the application. */
export function createJoinPacks({ api, now, nameFor }: JoinDeps): JoinModel {
  const store = createStore<JoinState>()(() => START);
  const get = store.getState;
  const set = (change: Partial<JoinState>): void => {
    store.setState(change);
  };
  /** The name is the first one of the packs, until the planner writes their own. */
  let isNamed = false;
  /** Raised when the dialog starts anew: an answer to what was asked before is about nothing any more. */
  let round = 0;

  const look = newestOnly(async (mine: number) => {
    const { area, view, picture, packs } = get();
    if (area === null || view === null) return;
    const isNew = picture === null;
    // The picture needs all that is seen in it, the figures only what the area touches.
    const seen = packs.filter(({ box }) => overlaps(box, isNew ? view : area));
    if (seen.length === 0) return;
    const reply = await api.lookAtJoin({
      items: seen.slice(0, MOST_PACKS).map(({ item }) => item),
      area: [...area],
      picture: isNew ? { box: [...view], width: PICTURE_WIDTH } : null,
    });
    if (mine !== round || !reply.ok) return;
    const { size, freeBytes, picture: drawn } = reply.value;
    set({
      estimate: { size, freeBytes },
      ...(drawn === null || view !== get().view ? {} : { picture: { view, ...drawn } }),
    });
    if (!isNamed) set({ name: nameFor(usedOf(get()).map(({ name }) => name)).slice(0, 100) });
  });

  return {
    store,
    show(wish) {
      const { build } = get();
      set({ isOpen: true });
      if (build?.kind === 'running') return;
      const area = firstArea(wish);
      if (area === null) return;
      round += 1;
      isNamed = false;
      const everything = around(wish.packs.map(({ box }) => box)) ?? area;
      const view = keptView(null, area, everything);
      set({ ...START, isOpen: true, packs: wish.packs, area, view });
      look(round);
    },
    reopen() {
      set({ isOpen: true });
    },
    hide() {
      set({ isOpen: false, ...(get().build?.kind === 'running' ? {} : { build: null }) });
    },
    setName(name) {
      isNamed = true;
      set({ name });
    },
    setArea(area, isDone) {
      set({ area });
      if (!isDone) return;
      const { packs, view } = get();
      const next = keptView(view, area, around(packs.map(({ box }) => box)) ?? area);
      if (next !== view) set({ view: next, picture: null });
      look(round);
    },
    async join() {
      const state = get();
      const { area, name, build } = state;
      if (area === null || !canJoin(state) || build?.kind === 'running') return;
      set({ build: { kind: 'running', startedMs: now(), steps: [] } });
      // In the order in which they were looked at: among packs that are alike the first counts.
      const used = new Set(usedOf(state));
      const items = state.packs.filter((pack) => used.has(pack)).map(({ item }) => item);
      set({ build: answerOf(await api.join({ name: name.trim(), area: [...area], items })) });
    },
    back() {
      set({ build: null });
      look(round);
    },
    async stop() {
      await api.cancel('join', false);
    },
    connect: () =>
      api.onProgress('join', (progress) => {
        const { build } = get();
        if (progress.kind !== 'building' || build?.kind !== 'running') return;
        set({ build: withStep(build, progress.step, now()) });
      }),
  };
}
