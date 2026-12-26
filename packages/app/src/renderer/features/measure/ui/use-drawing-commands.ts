/**
 * What the keys and the search box do with the drawings (`docs/design/keys.md`, ADR-0087).
 *
 * @remarks
 * Owns: which drawings each command acts on, and what is said where it did nothing or its effect may not
 * be seen.
 * Does not own: the keys (`shared/lib/keys`), the acts (`../model`), or the keys of what is being drawn
 * (`use-input.ts`), which come first.
 * Runs in: Electron renderer.
 */
import { useEffect, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import type { Geodetic } from '@miltiadis/domain';
import {
  cardOnShow,
  showCard,
  toggleCard,
  useCommands,
  type Commands,
  type Shortcut,
} from '@/shared/lib/index.ts';
import type { MapAdapter } from '@/shared/map-adapter/index.ts';
import {
  boxOf,
  canSimplify,
  conversionsOf,
  isPlainLine,
  partedAt,
  reversed,
  simpler,
} from '../lib/changes.ts';
import { centreOf, pointerOf } from '../lib/places.ts';
import { createClipboard } from '../model/clipboard.ts';
import { hasFill, isEdge, isPath, type MeasureKind } from '../model/kinds.ts';
import type { MeasureState } from '../model/measure-state.ts';
import type { Measurement } from '../model/measurement.ts';
import type { MeasureSession } from '../model/measure-session.ts';
import { canHaveType } from '../model/own-types.ts';

/** What shows least goes first: nothing that lies nearer to the line than this. */
export const SIMPLIFY_PX = 2;

/** One for the window, so that what was copied can be pasted in the project that is opened next. */
const clipboard = createClipboard();

const NONE: Commands = {};

/** Whether a drawing of `kind` is what `wanted` would make of it: an area, a corridor or a line of any kind. */
const isLike = (kind: MeasureKind, wanted: MeasureKind): boolean =>
  kind === wanted ||
  (wanted === 'closed' && isEdge(kind)) ||
  (wanted === 'line' && isPath(kind) && !hasFill(kind));

type Chosen = readonly Measurement[];
type Words = string | undefined;
const idsOf = (chosen: Chosen): readonly number[] => chosen.map(({ id }) => id);

/** The drawings that a command acts on: those that are chosen, else the one whose card shows. */
function chosenOf(session: MeasureSession): Chosen {
  const ids = session.inHand();
  const { committed } = session.store.getState();
  return committed.filter(({ id }) => ids.includes(id) && session.isShownOnMap(id));
}

/** The pointer that says where a leg starts; null for who draws by key, and goes on at the last point. */
function pointerOfLeg(map: MapAdapter, { store }: MeasureSession): Geodetic | null {
  const { draft, isByKeys } = store.getState();
  return isByKeys && draft.tool !== 'select' ? null : pointerOf(map);
}

export function useDrawingCommands(map: MapAdapter, session: MeasureSession): void {
  const { t } = useTranslation('drawing');
  const { arrange, store } = session;

  /** Acts on what is chosen; `all` also where it is locked, which copying it does not change. */
  const on =
    (act: (chosen: Chosen) => Words, takes: 'free' | 'all' = 'free') =>
    (): Words => {
      if (store.getState().draft.points.length > 0) return t('said.finishFirst');
      const chosen = chosenOf(session);
      if (chosen.length === 0) return t('said.chooseFirst');
      const its = takes === 'all' ? chosen : chosen.filter(({ id }) => !session.isLocked(id));
      return its.length === 0 ? t('said.locked') : act(its);
    };
  const choose = (tool: Extract<Shortcut, MeasureState['draft']['tool']>) => (): undefined => {
    // A card that is still open would lie over the place of the first point.
    showCard(null);
    session.send({ type: 'choose', tool }, true);
    map.focus();
  };
  const hold = (chosen: Chosen): void => {
    clipboard.hold(chosen, store.getState());
  };
  const convert = (kind: MeasureKind) =>
    on((chosen) => {
      if (chosen.every((each) => isLike(each.kind, kind))) return t('said.isAlready');
      if (!chosen.every((each) => conversionsOf(each).includes(kind))) return t('said.cannotBe');
      arrange.convert(idsOf(chosen), kind);
      return undefined;
    });
  const ask = (field: NonNullable<MeasureState['askedField']>) => (): Words => {
    store.setState({ askedField: field });
    return undefined;
  };
  const order = (to: 'front' | 'back') =>
    on((chosen) => {
      arrange.order(idsOf(chosen), to);
      return to === 'front' ? t('said.toFront') : t('said.toBack');
    });
  /** The shape of a line belongs to these tools: with a terrain tool in hand its letters do nothing. */
  const ofLine = (act: () => Words) => (): Words =>
    store.getState().isSuspended ? t('said.otherTool') : act();
  const isDrawing = (): boolean => store.getState().draft.points.length > 0;
  const shape = (its: 'curved' | 'roads') =>
    ofLine(() => {
      if (session.toggleShape(its)) return undefined;
      const noRoads = its === 'roads' && session.hasNoRoads();
      if (isDrawing()) {
        return noRoads && isPath(store.getState().draft.tool)
          ? t('said.noRoads')
          : t('said.cannotBe');
      }
      const [one, other] = chosenOf(session);
      if (other !== undefined) return t('said.one');
      if (one !== undefined && session.isLocked(one.id)) return t('said.locked');
      return noRoads ? t('said.noRoads') : t('said.noLine');
    });

  // In the search box too, `undo` means what its key does at that moment (`use-input.ts`).
  const isDrawingNow = useSyncExternalStore(store.subscribe, isDrawing);
  useCommands(
    isDrawingNow
      ? {
          undo() {
            session.send({ type: 'back' });
            return undefined;
          },
          redo: () => t('said.finishFirst'),
        }
      : NONE,
  );
  // A field that was asked for and never came is not asked for of the next drawing.
  useEffect(
    () =>
      store.subscribe((now, before) => {
        const isOther = now.shownId !== before.shownId || now.several !== before.several;
        if (isOther && now.askedField !== null) store.setState({ askedField: null });
      }),
    [store],
  );

  useCommands({
    select: choose('select'),
    distance: choose('distance'),
    bearing: choose('bearing'),
    area: choose('area'),
    rings: choose('rings'),
    text: choose('text'),
    freehand: choose('freehand'),
    marker: choose('marker'),
    draw() {
      toggleCard('draw');
      if (cardOnShow.getState().id === null) map.focus();
      return undefined;
    },
    addLeg: ofLine(() => {
      if (isDrawing()) return t('said.finishFirst');
      const near = pointerOfLeg(map, session);
      const start = near === null ? session.nextLeg() : session.startNear(near);
      if (start === undefined) return t('said.noLine');
      if (session.isLocked(start.id)) return t('said.locked');
      session.extend(start);
      if (near !== null) store.setState({ isByKeys: false });
      map.focus();
      return undefined;
    }),
    addPoint: ofLine(() => {
      if (isDrawing()) return t('said.finishFirst');
      const at = pointerOf(map) ?? centreOf(map);
      if (!session.addPoint(at)) {
        return session.isLocked(session.under(at)?.id ?? null) ? t('said.locked') : t('said.noLeg');
      }
      map.focus();
      return undefined;
    }),
    curved: shape('curved'),
    roads: shape('roads'),
    bend: ofLine(() => {
      if (isDrawing()) return t('said.finishFirst');
      session.setBending(!store.getState().isBending);
      return undefined;
    }),
    remove() {
      const { committed, draft } = store.getState();
      if (draft.points.length > 0) return t('said.finishFirst');
      session.removeShown();
      if (store.getState().committed !== committed) return undefined;
      return chosenOf(session).length === 0 ? t('said.chooseFirst') : t('said.locked');
    },

    chooseAll() {
      const { committed, draft } = store.getState();
      if (draft.points.length > 0) return t('said.finishFirst');
      const ids = idsOf(committed).filter(session.isShownOnMap);
      if (ids.length === 0) {
        return committed.length === 0 ? t('said.nothing') : t('said.noneShown');
      }
      session.send({ type: 'choose', tool: 'select' });
      session.pickAll(ids);
      return t('said.chosen', { count: ids.length });
    },
    letGo() {
      store.setState({ isChoosingSeveral: false });
      session.dismiss();
      return undefined;
    },
    copy: on((chosen) => {
      hold(chosen);
      return t('said.copied', { count: chosen.length });
    }, 'all'),
    cut: on((chosen) => {
      hold(chosen);
      arrange.remove(idsOf(chosen));
      return t('said.cut', { count: chosen.length });
    }),
    paste() {
      if (store.getState().draft.points.length > 0) return t('said.finishFirst');
      if (clipboard.isEmpty()) return t('said.nothingCopied');
      arrange.paste(clipboard.heldFor(store.getState()), pointerOf(map) ?? centreOf(map));
      return session.chosenIds().every(session.isShownOnMap) ? undefined : t('said.pastedUnseen');
    },
    duplicate: on((chosen) => {
      arrange.duplicate(idsOf(chosen));
      return undefined;
    }, 'all'),
    copyLook: on(([one]) => {
      if (one === undefined) return undefined;
      const { look, paint, labelStyle } = one;
      store.setState({ copiedLook: { look, paint, labelStyle } });
      return t('said.lookCopied');
    }, 'all'),
    useLook: on((chosen) => {
      const { copiedLook } = store.getState();
      if (copiedLook === null) return t('said.noLook');
      arrange.alter(idsOf(chosen), (each) => ({ ...each, ...copiedLook }));
      return undefined;
    }),
    lock: on((chosen) => {
      const isOn = !chosen.every((each) => each.isLocked);
      arrange.lock(idsOf(chosen), isOn);
      const count = chosen.length;
      if (!isOn && chosen.some(({ id }) => session.isLocked(id))) return t('said.inLocked');
      return isOn ? t('said.isLocked', { count }) : t('said.isUnlocked', { count });
    }, 'all'),
    join: on((chosen) => (arrange.connect(idsOf(chosen)) ? undefined : t('said.twoLines'))),
    toFront: order('front'),
    toBack: order('back'),
    giveType: on((chosen) => {
      if (chosen.length !== 1) return t('said.one');
      if (!chosen.every(({ kind }) => canHaveType(kind))) return t('said.noType');
      // The card for several, which also stands for one that is ticked, has no field for the type.
      store.setState({ isChoosingSeveral: false });
      return ask('type')();
    }),

    toLine: convert('line'),
    toArea: convert('closed'),
    toCorridor: convert('corridor'),
    split: on(([one]) => {
      const at = store.getState().picked?.at ?? pointerOf(map);
      const point = at === null ? undefined : (session.under(at)?.at ?? at);
      const isPoint = one !== undefined && point !== undefined && partedAt(one, point) !== null;
      return isPoint && arrange.split(one.id, point) ? undefined : t('said.splitAt');
    }),
    reverse: on((chosen) => {
      if (!chosen.every(isPlainLine)) return t('said.onlyLines');
      arrange.alter(idsOf(chosen), reversed);
      return undefined;
    }),
    simplify: on((chosen) => {
      if (!chosen.some(canSimplify)) return t('said.notSimpler');
      const leastM = SIMPLIFY_PX * session.metresPerPx();
      arrange.alter(idsOf(chosen), (each) => simpler(each, leastM));
      return undefined;
    }),
    turn: on(ask('turn')),
    resize: on(ask('size')),
    markAlong: on((chosen) =>
      chosen.length === 1 && chosen.every(isPlainLine) ? ask('along')() : t('said.oneLine'),
    ),

    chosenWhole: on((chosen) => {
      const box = boxOf(chosen);
      if (box !== null) map.camera.fitBox(box);
      return undefined;
    }, 'all'),
    meaning() {
      const isOpen = store.getState().meaningOf !== null;
      const of = chosenOf(session).length > 0 ? 'chosen' : 'map';
      store.setState({ meaningOf: isOpen ? null : of });
      return undefined;
    },
  });
}
