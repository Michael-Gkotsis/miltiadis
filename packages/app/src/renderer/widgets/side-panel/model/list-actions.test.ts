import type { Geodetic } from '@miltiadis/domain';
import { createMemorySettings } from '@miltiadis/domain/testing';
import { expect, test } from 'vitest';
import { createProjectDocument } from '@/entities/map-project/index.ts';
import { measureSessionOf } from '@/features/measure/index.ts';
import {
  createKeptArranging,
  KEPT_PART,
  type TerrainTools,
} from '@/features/terrain-tools/index.ts';
import type { MapAdapter } from '@/shared/map-adapter/index.ts';
import { createListActions, keyOf } from './list-actions.ts';

const at = (lonDeg: number): Geodetic => ({ latDeg: 38, lonDeg });

/** A project with three markers and one kept sight line, 1. */
function setUp() {
  const document = createProjectDocument();
  const map = {
    camera: { view: () => ({ bearingDeg: 0, metresPerPixel: 10 }), project: () => undefined },
    pointer: { setMode: () => undefined },
    createGeoJsonOverlay: () => ({ setData: () => undefined, remove: () => undefined }),
    isGroupVisible: () => true,
    basemapTiles: () => null,
    onBasePack: () => () => undefined,
  };
  // SAFETY: the session uses only these parts of the map.
  const session = measureSessionOf(map as unknown as MapAdapter, createMemorySettings(), document);
  for (const lonDeg of [24, 24.1, 24.2]) {
    session.send({ type: 'choose', tool: 'marker' });
    session.send({ type: 'tap', at: at(lonDeg) });
  }
  const line = {
    id: 1,
    kind: 'sight' as const,
    number: 1,
    label: '',
    names: { a: '', b: '' },
    a: at(24),
    b: at(24.1),
    observerMm: 2000,
    targetMm: 1000,
    radiusM: 800,
    groupId: null,
    isHidden: false,
    answer: null,
  };
  document.change(KEPT_PART, (state) => ({ ...state, lastId: 1, kept: [line] }));
  // SAFETY: only what is said to the tools about groups and about what is shown alone is used.
  const tools = {
    setNextGroup: () => undefined,
    showOnly: () => undefined,
    bringBack: () => undefined,
  };
  const actions = createListActions(
    document,
    session,
    tools as unknown as TerrainTools,
    createKeptArranging(document),
  );
  const drawings = () => session.store.getState().committed;
  const kept = () => document.get(KEPT_PART).kept;
  return { document, session, actions, drawings, kept };
}
const [ONE, TWO, THREE, LINE] = [
  keyOf('drawing', 1),
  keyOf('drawing', 2),
  keyOf('drawing', 3),
  keyOf('kept', 1),
];

test(
  'drawings and kept lines are grouped, hidden and removed together, each by one step of the undo',
  { tags: ['hot:formats'] },
  () => {
    const { document, actions, drawings, kept } = setUp();
    const inGroup = () => [...drawings(), ...kept()].map(({ groupId }) => groupId);
    const id = actions.makeGroup([ONE, THREE, LINE], () => 'Crossing') ?? 0;
    expect.soft(inGroup()).toEqual([id, null, id, id]);
    document.undo();
    expect.soft(inGroup()).toEqual([null, null, null, null]);
    expect.soft(actions.groups.list()).toEqual([]);
    document.redo();
    expect.soft(inGroup()).toEqual([id, null, id, id]);

    actions.hide([TWO, LINE], true);
    expect.soft([drawings()[1]?.isHidden, kept()[0]?.isHidden]).toEqual([true, true]);
    document.undo();
    expect.soft([drawings()[1]?.isHidden === true, kept()[0]?.isHidden]).toEqual([false, false]);

    // What changes nothing is no step: one undo still takes back the group.
    actions.place([LINE], id, null);
    actions.hide([LINE], false);
    actions.group([THREE, LINE], id);
    document.undo();
    expect.soft(actions.groups.list()).toEqual([]);
    document.redo();

    // Before another of its kind, whatever the hand held.
    actions.place([THREE], id, ONE);
    expect.soft(drawings().map((each) => each.id)).toEqual([3, 1, 2]);

    actions.removeGroup(id, [ONE, THREE, LINE]);
    expect.soft([drawings().map((each) => each.id), kept().length]).toEqual([[2], 0]);
    document.undo();
    expect.soft(inGroup()).toEqual([id, id, null, id]);
    expect.soft(actions.groups.list()).toHaveLength(1);
  },
);

test(
  'a hidden group leaves each member its own choice, and what is locked is not taken with its group',
  { tags: ['hot:view'] },
  () => {
    const { document, session, actions, drawings, kept } = setUp();
    const id = actions.makeGroup([ONE, TWO, LINE], () => 'Crossing') ?? 0;
    const shown = () => [1, 2, 3].filter(session.isShownOnMap);
    actions.hide([ONE], true);
    session.setGroupHidden(id, true);
    expect.soft(shown()).toEqual([3]);
    session.setGroupHidden(id, false);
    expect.soft(shown()).toEqual([2, 3]);

    // Alone for a while, also what is hidden; then all as it was.
    actions.showOnly([ONE]);
    expect.soft(shown()).toEqual([1]);
    actions.showOnly(null);
    expect.soft(shown()).toEqual([2, 3]);
    session.setGroupHidden(id, true);
    actions.hide([LINE], true);
    actions.showAll();
    expect.soft([shown(), kept()[0]?.isHidden]).toEqual([[1, 2, 3], false]);
    document.undo();
    expect.soft([shown(), kept()[0]?.isHidden]).toEqual([[3], true]);
    document.redo();

    // The eye of a row in a hidden group shows it, and nothing that is hidden by itself.
    session.setGroupHidden(id, true);
    actions.hide([ONE], true);
    actions.reveal([TWO]);
    expect.soft(shown()).toEqual([2, 3]);
    actions.reveal([ONE]);
    // To hide the one that is shown alone ends that, or its eye would seem to do nothing.
    actions.showOnly([TWO]);
    expect.soft(shown()).toEqual([2]);
    actions.hide([TWO], true);
    expect.soft(shown()).toEqual([1, 3]);
    actions.reveal([TWO]);

    actions.lock([TWO, LINE], true);
    actions.removeGroup(id, [ONE, TWO, LINE]);
    expect.soft(drawings().map((each) => each.id)).toEqual([2, 3]);
    expect.soft(kept()).toEqual([]);
    expect.soft(actions.groups.list()).toHaveLength(1);

    actions.lock([TWO], false);
    actions.groups.setLocked(id, true);
    expect.soft(actions.makeGroup([TWO], () => 'None')).toBeNull();
    actions.remove([TWO]);
    actions.rename(TWO, 'Ford');
    actions.group([THREE], null);
    expect.soft(drawings()).toMatchObject([{ id: 2, label: '' }, { id: 3 }]);
  },
);
