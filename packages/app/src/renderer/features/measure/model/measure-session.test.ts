import { SettingDefaults, type Geodetic, type Settings } from '@miltiadis/domain';
import { expect, test } from 'vitest';
import { createProjectDocument } from '@/entities/map-project/index.ts';
import type { MapAdapter } from '@/shared/map-adapter/index.ts';
import { bearingOf } from '@/shared/lib/index.ts';
import { createClipboard } from './clipboard.ts';
import { DRAWINGS_PART } from './drawings-part.ts';
import { sourced } from '../config/official-meanings.ts';
import { firstLookOf } from './look.ts';
import { FIGURE_STYLE } from './measurement.ts';
import { measureSessionOf } from './measure-session.ts';

const at = (lonDeg: number, latDeg = 38): Geodetic => ({ latDeg, lonDeg });
const [A, B, C] = [at(24), at(24.01), at(24.02)];

/** A map of 10,000 pixels to the degree, with the drawings' layers on or off. */
function setUp(shown: { isOn: boolean }, document = createProjectDocument()) {
  const map = {
    camera: {
      view: () => ({ bearingDeg: 0, metresPerPixel: 10 }),
      project: (lonDeg: number, latDeg: number, out: Float64Array) => {
        out.set([lonDeg * 10_000, -latDeg * 10_000]);
      },
      projectPath: (places: readonly Geodetic[]) =>
        places.map(({ lonDeg, latDeg }) => [lonDeg * 10_000, -latDeg * 10_000]),
    },
    pointer: { setMode: () => undefined },
    createGeoJsonOverlay: () => ({ setData: () => undefined, remove: () => undefined }),
    isGroupVisible: () => shown.isOn,
    basemapTiles: () => null,
    onBasePack: () => () => undefined,
  };
  const settings: Settings = {
    get: (key) => Promise.resolve({ ok: true, value: SettingDefaults[key] }),
    set: () => Promise.resolve({ ok: true, value: undefined }),
    subscribe: () => () => undefined,
  } as Settings;
  // SAFETY: the session uses only these parts of the map.
  return measureSessionOf(map as unknown as MapAdapter, settings, document);
}

test(
  'what is removed is what is lit up, hidden drawings take no press, and no empty text is left',
  { tags: ['hot:view'] },
  () => {
    const shown = { isOn: true };
    const session = setUp(shown);
    const ids = () => session.store.getState().committed.map(({ id }) => id);
    const draw = (...points: Geodetic[]): void => {
      session.send({ type: 'choose', tool: 'distance' });
      for (const point of points) session.send({ type: 'tap', at: point });
      session.send({ type: 'finish' });
    };
    draw(A, B, C);
    draw(at(24, 39), at(24.01, 39));
    session.send({ type: 'choose', tool: 'select' });

    // A press finds a point, then a line; with the layer off, neither.
    expect.soft(session.under(at(24.0101))).toEqual({ id: 1, at: B });
    expect.soft(session.under(at(24.005, 38.0005))).toEqual({ id: 1 });
    shown.isOn = false;
    expect.soft(session.under(B)).toBeNull();
    expect.soft(session.startNear(B)).toBeUndefined();
    session.extend();
    expect.soft(session.store.getState().draft.points).toEqual([]);
    session.pick({ id: 1, at: B });
    session.removeShown();
    expect.soft(ids()).toEqual([1, 2]);
    shown.isOn = true;

    // A leg from the middle belongs to the same distance, and cancelling one changes nothing.
    session.extend({ id: 1, at: B }, at(24.01, 38.01));
    session.send({ type: 'finish' });
    session.extend({ id: 1, at: A }, at(23.99));
    session.send({ type: 'cancel' });
    expect.soft(ids()).toEqual([1, 2]);
    expect.soft(session.store.getState().committed[0]?.branches).toEqual([[B, at(24.01, 38.01)]]);

    // A move that is taken away leaves the point; one that is kept takes the branch along.
    session.pick({ id: 1, at: B });
    session.move(B, at(24.011));
    session.endMove(false);
    expect.soft(session.store.getState().committed[0]?.points).toEqual([A, B, C]);
    session.move(B, at(24.011));
    session.endMove(true);
    expect.soft(session.store.getState().committed[0]?.branches[0]?.[0]).toEqual(at(24.011));

    // A point put on a line lies on it, is chosen, and starts a leg; not on a point, nor off every line.
    const session2 = setUp({ isOn: true });
    session2.send({ type: 'choose', tool: 'distance' });
    for (const point of [A, B]) session2.send({ type: 'tap', at: point });
    session2.send({ type: 'finish' });
    expect
      .soft([session2.addPoint(B), session2.addPoint(at(24.005, 38.1))])
      .toEqual([false, false]);
    expect.soft(session2.addPoint(at(24.004, 38.0005))).toBe(true);
    const put = session2.store.getState().picked?.at;
    expect.soft(put?.latDeg).toBe(38);
    expect.soft(put?.lonDeg).toBeCloseTo(24.004, 9);
    expect.soft(session2.nextLeg()).toEqual({ id: 1, at: put });
    if (put !== undefined) session2.takeOut({ id: 1, at: put });
    expect.soft(session2.store.getState().committed[0]?.points).toEqual([A, B]);
    // Of two lines in the same place it goes to the chosen one.
    session2.send({ type: 'choose', tool: 'distance' });
    for (const point of [B, A]) session2.send({ type: 'tap', at: point });
    session2.send({ type: 'finish' });
    for (const id of [1, 2]) {
      session2.pick({ id });
      session2.addPoint(at(24.004, 38.0005));
      expect.soft(session2.store.getState().picked?.id).toBe(id);
    }

    // A leg by numbers ends where it was said, though a point lies near enough to join, and goes on
    // from the last one; the chosen line it starts from keeps its points.
    const byNumbers = setUp({ isOn: true });
    byNumbers.send({ type: 'choose', tool: 'distance' });
    for (const point of [A, B]) byNumbers.send({ type: 'tap', at: point });
    byNumbers.send({ type: 'finish' });
    byNumbers.pick({ id: 1 });
    expect.soft(byNumbers.numbersFrom()).toEqual(B);
    byNumbers.addTypedLeg(at(24.0201));
    expect.soft(byNumbers.numbersFrom()).toEqual(at(24.0201));
    byNumbers.addTypedLeg(at(24.0001));
    byNumbers.send({ type: 'finish' });
    const drawn = () => byNumbers.store.getState().committed;
    const whole = [A, B, at(24.0201), at(24.0001)];
    expect.soft(drawn().map(({ points }) => points)).toEqual([whole]);

    // Hidden, it is not chosen and takes no press; removed, it comes back in its place, once.
    byNumbers.setHidden(1, true);
    expect.soft([byNumbers.under(B), byNumbers.store.getState().shownId]).toEqual([null, null]);
    byNumbers.setHidden(1, false);
    byNumbers.send({ type: 'choose', tool: 'distance' });
    for (const point of [at(24, 39), at(24.01, 39)]) byNumbers.send({ type: 'tap', at: point });
    byNumbers.send({ type: 'finish' });
    byNumbers.pick({ id: 1 });
    byNumbers.removeShown();
    expect.soft(drawn().map(({ id }) => id)).toEqual([2]);
    byNumbers.undo();
    expect.soft(drawn().map(({ id }) => id)).toEqual([1, 2]);
    expect.soft(drawn()[0]?.points).toEqual(whole);

    // Lit up in the list, the second goes, though the first is chosen; then a chosen leg.
    session.hint({ id: 2 });
    session.removeShown();
    expect.soft(ids()).toEqual([1]);
    session.pick({ id: 1, leg: 2 });
    session.removeShown();
    expect.soft(session.store.getState().committed[0]?.branches).toEqual([]);

    // A text that is left without words goes, by a second one as by closing its field.
    session.send({ type: 'choose', tool: 'text' });
    session.send({ type: 'tap', at: A });
    session.send({ type: 'doubleTap', at: A });
    session.send({ type: 'tap', at: C });
    expect.soft(ids()).toEqual([1, 4]);
    session.update(4, { label: 'Hill' });
    session.send({ type: 'tap', at: B });
    session.type(null);
    expect.soft(ids()).toEqual([1, 4]);
    // Or by emptying it in the list and taking up another tool.
    session.update(4, { label: '' });
    session.send({ type: 'choose', tool: 'area' });
    expect.soft(ids()).toEqual([1]);
  },
);

test(
  'a point that is placed or moved near another joins it, unless a leg would lose its length',
  { tags: ['hot:view'] },
  () => {
    const shown = { isOn: true };
    const session = setUp(shown);
    const drawing = (id: number) => session.store.getState().committed.find((it) => it.id === id);
    const place = (...points: Geodetic[]): void => {
      for (const point of points) session.place(point, false);
    };
    session.send({ type: 'choose', tool: 'distance' });
    place(A, C);
    session.send({ type: 'finish' });

    // 8 pixels from C it ends on C, and says so before; 20 pixels off it does not.
    const beside = at(24.0208);
    place(at(24.05), at(24.05, 38.02), at(24.022));
    expect.soft(session.join(beside)).toEqual(C);
    expect.soft(session.isJoined(C)).toBe(true);
    // Back to its own first point, but right beside the last one there is a new point.
    place(at(24.0505), at(24.0505, 38.0005), beside);
    session.send({ type: 'finish' });
    expect
      .soft(drawing(2)?.points)
      .toEqual([at(24.05), at(24.05, 38.02), at(24.022), at(24.05), at(24.0505, 38.0005), C]);

    // With the layer off there is nothing to join.
    shown.isOn = false;
    expect.soft(session.join(beside)).toBe(beside);
    shown.isOn = true;

    // A press at the first corner closes an area, without a corner more.
    session.send({ type: 'choose', tool: 'area' });
    place(at(24.1), at(24.11), at(24.11, 38.01), at(24.1005));
    expect.soft(drawing(3)?.points).toEqual([at(24.1), at(24.11), at(24.11, 38.01)]);
    // Nor does it come back to a corner that stands on another drawing.
    place(C, at(24.02, 38.01));
    expect.soft(session.isJoined(C)).toBe(false);
    session.send({ type: 'cancel' });

    // A finished point is moved onto one of another drawing; onto its neighbour it is not.
    session.send({ type: 'choose', tool: 'select' });
    session.pick({ id: 1, at: A });
    session.move(A, at(24.0995));
    session.endMove(true);
    expect.soft(drawing(1)?.points).toEqual([at(24.1), C]);
    session.move(at(24.1), at(24.0195));
    session.endMove(true);
    expect.soft(drawing(1)?.points).toEqual([at(24.0195), C]);
  },
);

test(
  'a leg keeps to 15 degrees while Ctrl is held, but joins a point close by unless Alt is held',
  { tags: ['hot:view'] },
  () => {
    const session = setUp({ isOn: true });
    const drawing = (id: number) => session.store.getState().committed.find((it) => it.id === id);
    const bearing = (to: Geodetic | undefined): number | undefined =>
      to === undefined
        ? undefined
        : bearingOf(A, to, { reference: 'grid', system: 'wgs84-mgrs', decimalYear: 2027 })?.degrees;
    session.send({ type: 'choose', tool: 'distance' });
    session.place(A, false);
    const rough = at(24.01, 38.0045);
    expect.soft(bearing(rough)).toBe(62);
    session.store.setState({ isCtrlHeld: true });
    expect.soft(bearing(session.join(rough))).toBe(60);
    session.store.setState({ isCtrlHeld: false, isAngleFixed: true });
    session.place(rough, false);
    session.toggleShape('curved');
    // This map has no roads to follow, so the shape stays.
    session.toggleShape('roads');
    session.send({ type: 'finish' });
    expect.soft(session.store.getState().isAngleFixed).toBe(false);
    expect.soft(bearing(drawing(1)?.points[1])).toBe(60);
    // The shape was that of one drawing.
    expect.soft(drawing(1)?.shape).toBe('curved');
    expect.soft(session.store.getState().nextShape).toBe('straight');

    // The end of the first line lies within reach: it wins over the angle, and `Alt` over both.
    session.place(at(24.02, 38.02), false);
    const end = drawing(1)?.points[1] ?? A;
    const beside = { ...end, lonDeg: end.lonDeg + 0.0005 };
    session.store.setState({ isCtrlHeld: true });
    expect.soft(session.join(beside)).toEqual(end);
    session.store.setState({ isCtrlHeld: false, isAltHeld: true });
    expect.soft(session.join(beside)).toBe(beside);
    session.store.setState({ isAltHeld: false, isJoinOff: true });
    expect.soft(session.join(beside)).toBe(beside);
    session.send({ type: 'cancel' });
    expect.soft(session.store.getState().isJoinOff).toBe(false);

    // A leg is pulled out, and back at its middle it is straight again.
    session.setBending(true);
    const middle = { latDeg: (A.latDeg + end.latDeg) / 2, lonDeg: (A.lonDeg + end.lonDeg) / 2 };
    const leg = session.bendAt({ ...middle, latDeg: middle.latDeg + 0.0005 });
    expect.soft(leg).toMatchObject({ id: 1, a: A, b: end });
    if (leg === null) return;
    session.bend(1, leg, C);
    session.endBend(false);
    expect.soft(drawing(1)?.bends).toEqual([]);
    session.bend(1, leg, C);
    session.endBend(true);
    const [bend] = drawing(1)?.bends ?? [];
    expect.soft(bend).toMatchObject({ a: A, b: end });
    expect.soft(bend?.via.latDeg).toBeCloseTo(C.latDeg, 3);
    expect.soft(bend?.via.lonDeg).toBeCloseTo(C.lonDeg, 3);
    session.bend(1, leg, middle);
    session.endBend(true);
    expect.soft(drawing(1)?.bends).toEqual([]);
  },
);

test(
  'undo and redo go through every change, several at once are one step, and what is locked stays',
  { tags: ['hot:view'] },
  () => {
    const document = createProjectDocument();
    const session = setUp({ isOn: true }, document);
    const { store, arrange } = session;
    const list = () => store.getState().committed;
    const draw = (tool: 'line' | 'text', ...points: Geodetic[]): void => {
      session.send({ type: 'choose', tool });
      for (const point of points) session.send({ type: 'tap', at: point });
      session.send({ type: 'finish' });
    };
    draw('line', A, B);
    draw('line', at(24, 39), at(24.01, 39));
    session.update(2, { label: 'f' });
    session.update(2, { label: 'ford' });
    session.pickAll([1, 2]);
    arrange.duplicate([1, 2]);
    expect(list().map(({ id }) => id)).toEqual([1, 2, 3, 4]);
    expect(session.chosenIds()).toEqual([3, 4]);
    const full = list();

    session.undo();
    expect(list().map(({ id, label }) => [id, label])).toEqual([
      [1, ''],
      [2, 'ford'],
    ]);
    // What was typed in one go is one step.
    session.undo();
    expect(list()[1]?.label).toBe('');
    session.redo();
    session.redo();
    expect(list()).toEqual(full);
    // A new drawing never takes the number of one that was undone, and ends the redo.
    session.undo();
    draw('line', B, C);
    expect(list().at(-1)?.id).toBe(5);
    expect(store.getState().canRedo).toBe(false);

    // A text that was never written is no step of its own.
    draw('text', at(24, 38.5));
    session.dismiss();
    session.undo();
    expect(list().map(({ id }) => id)).toEqual([1, 2]);

    // To hide one is a step too, the first time as well, and undoing something else does not show it.
    const isHidden = () => list()[1]?.isHidden === true;
    session.update(1, { label: 'way' });
    session.setHidden(2, true);
    session.undo();
    expect([isHidden(), list()[0]?.label]).toEqual([false, 'way']);
    session.redo();
    expect(isHidden()).toBe(true);
    session.undo();
    session.undo();

    session.update(1, { isLocked: true });
    const before = list()[0];
    session.pickAll([1, 2]);
    session.carry(A, at(24.5));
    session.endCarry(true);
    session.removeShown();
    session.remove(1);
    session.update(1, { label: 'no' });
    expect(list()).toEqual([before]);
    session.update(1, { isLocked: false });
    session.remove(1);
    expect(list()).toEqual([]);

    // Another project takes the place of this one: nothing of it is chosen, and there is nothing to undo.
    session.pickAll([4]);
    const drawn = { ...DRAWINGS_PART.empty, committed: full, lastId: 4 };
    document.load(new Map([[DRAWINGS_PART.path, drawn]]));
    session.undo();
    expect(list()).toEqual(full);
    expect([session.chosenIds(), store.getState().canUndo]).toEqual([[], false]);
    draw('line', A, C);
    expect(list().at(-1)?.id).toBe(5);

    // What is copied is pasted with its middle where it is asked for, in one step and as it was. It keeps
    // its group in the same project, and not one of the same name and number in another.
    const clipboard = createClipboard();
    const group = arrange.newGroup([1, 2], 'Way in');
    clipboard.hold(list().slice(0, 2), store.getState());
    const groupsAfterPaste = () => {
      arrange.paste(clipboard.heldFor(store.getState()), at(25));
      return list()
        .slice(-2)
        .map(({ groupId }) => groupId);
    };
    expect(groupsAfterPaste()).toEqual([group, group]);
    expect(list().at(-1)?.label).toBe('ford');
    session.undo();
    expect(list()).toHaveLength(5);
    document.load(new Map([[DRAWINGS_PART.path, DRAWINGS_PART.empty]]));
    expect(arrange.newGroup([], 'Way in')).toBe(group);
    expect(groupsAfterPaste()).toEqual([null, null]);
    const lons = list().flatMap(({ points }) => points.map(({ lonDeg }) => lonDeg));
    expect((Math.min(...lons) + Math.max(...lons)) / 2).toBeCloseTo(25, 6);
  },
);

test(
  'a type changes with its drawings, says nothing of what it cannot be, and no meaning is official without a source',
  { tags: ['hot:view'] },
  () => {
    const session = setUp({ isOn: true });
    const { store, arrange } = session;
    const list = () => store.getState().committed;
    const line = (...points: Geodetic[]): void => {
      session.send({ type: 'choose', tool: 'line' });
      for (const point of points) session.send({ type: 'tap', at: point });
      session.send({ type: 'finish' });
    };
    line(A, B, C);
    line(at(24, 39), at(24.01, 39));
    const type = {
      ...({ name: 'Way', meaning: '', kind: 'line', paint: 'red', marker: null } as const),
      ...{ look: firstLookOf('line'), labelStyle: FIGURE_STYLE },
    };
    // Kept and given in one step.
    session.addType(type, 1);
    expect(list().map(({ typeId, paint }) => [typeId, paint])).toEqual([
      [1, 'red'],
      [null, 'black'],
    ]);
    session.undo();
    expect([store.getState().ownTypes, list()[0]?.typeId]).toEqual([[], null]);
    session.redo();
    // Other words leave a look that was tuned; another look does not.
    session.update(1, { paint: 'blue' });
    session.changeType({ ...type, id: 1, meaning: 'A way we take.' });
    expect(list()[0]?.paint).toBe('blue');
    session.changeType({ ...type, id: 1, paint: 'green' });
    expect(list()[0]?.paint).toBe('green');
    arrange.convert([1], 'closed');
    expect(list()[0]).toMatchObject({ kind: 'closed', typeId: null, paint: 'green' });
    session.undo();
    session.changeType({ ...type, id: 1, kind: 'marker' });
    expect(list()[0]?.typeId).toBeNull();
    session.undo();
    session.removeType(1);
    expect([store.getState().ownTypes, list()[0]?.typeId]).toEqual([[], null]);

    const words = { meaning: 'A thing', source: 'A book', edition: '1' };
    expect(sourced(words)).toBe(words);
    expect([sourced({ ...words, source: ' ' }), sourced({ ...words, edition: '' })]).toEqual([
      null,
      null,
    ]);
  },
);

test(
  'lines are parted, joined and marked, and of two in one place the upper one is taken',
  { tags: ['hot:view'] },
  () => {
    const session = setUp({ isOn: true });
    const { store, arrange } = session;
    const ids = () => store.getState().committed.map(({ id }) => id);
    const draw = (): void => {
      session.send({ type: 'choose', tool: 'line' });
      for (const point of [A, B, C]) session.send({ type: 'tap', at: point });
      session.send({ type: 'finish' });
      session.send({ type: 'choose', tool: 'select' });
    };
    draw();
    expect(arrange.split(1, B)).toBe(true);
    expect(ids()).toEqual([1, 2]);
    expect(arrange.connect([1, 2])).toBe(true);
    expect(store.getState().committed.map(({ points }) => points)).toEqual([[A, B, C]]);

    draw();
    session.dismiss();
    const [upper] = ids().toReversed();
    const middle = at(24.005);
    expect(session.under(middle)?.id).toBe(upper);
    arrange.order([1], 'front');
    session.dismiss();
    expect(session.under(middle)?.id).toBe(1);

    arrange.markAlong(1, 500, { group: 'Along', labelOf: String });
    const markers = store.getState().committed.filter(({ kind }) => kind === 'marker');
    expect(markers.map(({ label }) => label)).toEqual(['500', '1000', '1500']);
    session.undo();
    expect(ids()).toHaveLength(2);
  },
);
