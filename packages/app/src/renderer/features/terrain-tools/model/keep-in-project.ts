/**
 * Holds what is kept on the map and what the project saves of it together, in both directions
 * (`docs/plans/map-projects.md` section 4).
 *
 * @remarks
 * Owns: which changes of the kept lines and views are one step of the undo, putting back what an undo or
 * another project brings, telling the tools which groups are hidden, noting the last answers, and telling
 * which of them another pack changed.
 * Does not own: the tools (`terrain-tools.ts`), the form in which it is saved (`kept-part.ts`) or the
 * project (`entities/map-project`).
 * Runs in: Electron renderer.
 *
 * All changes of one event are taken together, and those of a drag at its end, so a drag is one step.
 */
import type { StoreApi } from 'zustand/vanilla';
import { GROUPS_PART, type MapProject, type ProjectPack } from '@/entities/map-project/index.ts';
import type { Service } from './answers.ts';
import {
  isSamePack,
  packOf,
  readsSame,
  type AnswerChanges,
  type ChangedAnswer,
} from './changed-answers.ts';
import type { Kept } from './kept.ts';
import {
  answerOf,
  isOfSamePack,
  isSameAsked,
  isSameQuestion,
  KEPT_PART,
  questionOf,
  saysSame,
  type Asked,
} from './kept-part.ts';
import type { TerrainTools } from './terrain-tools.ts';

/** Names what is typed or drawn by a slider, so that its changes are one step; undefined for others. */
function gestureOf(before: readonly Asked[], after: readonly Asked[]): string | undefined {
  if (before.length !== after.length) return undefined;
  const changed = after.flatMap((now, i) => {
    const was = before[i];
    return was === undefined || was === now ? [] : [{ was, now }];
  });
  const [first] = changed;
  if (first === undefined || changed.length > 1 || first.was.id !== first.now.id) return undefined;
  const { was, now } = first;
  const fields = [
    was.label !== now.label && 'label',
    was.names.a !== now.names.a && 'a',
    was.names.b !== now.names.b && 'b',
    was.observerMm !== now.observerMm && 'eye',
    was.targetMm !== now.targetMm && 'target',
    was.radiusM !== now.radiusM && 'range',
    (was.a !== now.a || was.b !== now.b || was.kind !== now.kind) && 'place',
    was.isHidden !== now.isHidden && 'hidden',
  ].filter((field) => field !== false);
  const [field] = fields;
  const isTyped = fields.length === 1 && field !== 'place' && field !== 'hidden';
  return isTyped ? `terrain.${String(now.id)}.${String(field)}` : undefined;
}

/** Keeps `tools` and `project` together from now on; `packOnMap` is the pack that answers. */
export function keepInProject(
  tools: TerrainTools,
  terrain: Pick<Service, 'store'>,
  { document, store: opened }: Pick<MapProject, 'document' | 'store'>,
  packOnMap: () => ProjectPack,
  changes: StoreApi<AnswerChanges>,
): void {
  /** Answers of a question, a setting or a pack that is no more; the next one takes their place. */
  const old = new WeakSet();
  const isOld = ({ line, counts }: Kept): boolean =>
    (line !== null && old.has(line)) || (counts !== null && old.has(counts));
  const outdate = ({ line, counts }: Kept): void => {
    if (line !== null) old.add(line);
    if (counts !== null) old.add(counts);
  };

  const noteAnswers = (): void => {
    const pack = packOnMap();
    const now = terrain.store.getState();
    if (now.status !== 'ready' || now.manifest.contentHash !== pack?.contentHash) return;
    const settings = tools.settings.store.getState();
    const { kept } = tools.store.getState();
    const { openedWith } = opened.getState();
    const isItsOwn = openedWith === null || isSamePack(openedWith, pack);
    let again = 0;
    const changed: ChangedAnswer[] = [];
    document.note(KEPT_PART, (state) => {
      const next = state.kept.map((asked) => {
        const its = kept.find(({ id }) => id === asked.id);
        if (its === undefined || isOld(its) || !isSameQuestion(asked, its)) return asked;
        const answer = answerOf(its, settings, pack);
        const { answer: saved } = asked;
        const isOther = !isItsOwn && saved !== null && !isSamePack(packOf(saved), pack);
        if (isOther && (answer !== null || its.problem === 'outside')) {
          again += 1;
          const isChanged = answer === null || !readsSame(saved, answer);
          if (isChanged) changed.push({ ...questionOf(asked), was: saved, now: answer });
        }
        // What the pack of the opened project said stays, to be compared with, until the question changes.
        if (answer === null || isOther) return asked;
        const isSame = saved !== null && isOfSamePack(saved, answer) && saysSame(saved, answer);
        return isSame ? asked : { ...asked, answer };
      });
      return next.every((each, i) => each === state.kept[i]) ? state : { ...state, kept: next };
    });
    const before = changes.getState();
    if (before.again === again && JSON.stringify(before.changed) === JSON.stringify(changed))
      return;
    changes.setState({ again, changed });
  };

  const toProject = (): void => {
    const { kept, places } = tools.store.getState();
    if (places.drag !== null) return;
    const before = document.get(KEPT_PART);
    const next = kept.map((each) => {
      const was = before.kept.find(({ id }) => id === each.id);
      if (was !== undefined && isSameAsked(was, each)) return was;
      const isSame = was !== undefined && isSameQuestion(was, each);
      if (was !== undefined && !isSame) outdate(each);
      return { ...questionOf(each), answer: isSame ? was.answer : null };
    });
    const isSameList =
      next.length === before.kept.length && next.every((each, i) => each === before.kept[i]);
    if (!isSameList) {
      const lastId = next.reduce((most, { id }) => Math.max(most, id), before.lastId);
      document.change(
        KEPT_PART,
        (state) => ({ ...state, lastId, kept: next }),
        gestureOf(before.kept, next),
      );
    }
    noteAnswers();
  };

  /** Puts what an undo or another project brings on the map. */
  const fromProject = (): void => {
    const state = document.get(KEPT_PART);
    const { kept } = tools.store.getState();
    const isSame =
      kept.length === state.kept.length &&
      state.kept.every((asked, i) => {
        const its = kept[i];
        return its?.id === asked.id && isSameAsked(asked, its);
      });
    // Only an opening starts the count again.
    const isOpened = document.store.getState().work === 0;
    if (isSame && !isOpened) return;
    const next = state.kept.map((asked): Kept => {
      const its = kept.find(({ id }) => id === asked.id);
      return its !== undefined && isSameQuestion(asked, its)
        ? { ...its, ...questionOf(asked) }
        : {
            ...questionOf(asked),
            line: null,
            counts: null,
            problem: null,
            isAway: false,
            isLeftOut: false,
          };
    });
    tools.replaceKept(next, state.lastId, isOpened);
  };

  let groups = document.get(GROUPS_PART);
  tools.followGroups(groups.groups);

  let isDue = false;
  let isWriting = false;
  /** What the project held when it was last looked at. */
  let seen = document.get(KEPT_PART);
  const soon = (): void => {
    if (isDue) return;
    isDue = true;
    queueMicrotask(() => {
      isDue = false;
      isWriting = true;
      toProject();
      isWriting = false;
    });
  };

  if (seen !== KEPT_PART.empty) fromProject();
  // Another project, or the pack that it was made with.
  opened.subscribe((state, before) => {
    if (state.openings === before.openings) return;
    tools.showOnly(null);
    tools.setNextGroup(null);
    soon();
  });
  document.store.subscribe(() => {
    const nowGroups = document.get(GROUPS_PART);
    if (nowGroups !== groups) {
      groups = nowGroups;
      tools.followGroups(groups.groups);
    }
    const now = document.get(KEPT_PART);
    // A question that was noted in between says nothing of what is kept, which may not be written yet.
    const isOther = now.kept !== seen.kept;
    seen = now;
    if (isOther && !isWriting) fromProject();
  });
  tools.store.subscribe((state, before) => {
    if (state.kept !== before.kept || state.places.drag !== before.places.drag) soon();
  });
  tools.settings.store.subscribe((now, before) => {
    if (now.blockMode === before.blockMode && now.isCurved === before.isCurved) return;
    for (const each of tools.store.getState().kept) outdate(each);
  });
  terrain.store.subscribe(() => {
    for (const each of tools.store.getState().kept) outdate(each);
  });
}
