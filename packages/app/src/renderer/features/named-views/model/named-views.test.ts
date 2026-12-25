import { expect, test } from 'vitest';
import { createStore } from 'zustand/vanilla';
import { createProjectDocument, type MapProject } from '@/entities/map-project/index.ts';
import type { CameraPose } from '@/shared/map-adapter/index.ts';
import { MAP_PART } from './map-part.ts';
import { createNamedViews, isShown } from './named-views.ts';
import { keepPresentView } from './present-view.ts';

const pose = (lonDeg: number, bearingDeg = 0): CameraPose => ({
  center: { latDeg: 38.25, lonDeg },
  zoom: 12.5,
  bearingDeg,
  pitchDeg: 30,
  relief: null,
});

/** A map that stands where it is told, and an empty project. */
function setUp() {
  let now = pose(24);
  const listeners = new Set<() => void>();
  const stand = (next: CameraPose): void => {
    now = next;
    for (const tell of listeners) tell();
  };
  const listen = (listener: () => void) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  };
  const map = {
    camera: { pose: () => now, jumpTo: stand },
    onMoveEnd: listen,
    relief: { onChange: listen },
  } as unknown as Parameters<typeof keepPresentView>[0];
  return { map, stand, where: () => now, document: createProjectDocument() };
}

test(
  'a view that was kept shows the map as it was, and the list has undo without using a number twice',
  { tags: ['hot:view'] },
  () => {
    const { map, stand, where, document } = setUp();
    const views = createNamedViews(document, () => map);
    const names = () => views.list().map(({ id, name }) => `${String(id)} ${name}`);

    stand({ ...pose(24.1, -45), relief: 2 });
    views.keep(' Ridge ');
    stand(pose(24.2));
    views.keep('Ford');
    expect.soft(names()).toEqual(['1 Ridge', '2 Ford']);
    expect.soft(views.list().map((each) => isShown(each, views.present()))).toEqual([false, true]);
    views.goTo(1);
    expect.soft(where()).toEqual({ ...pose(24.1, 315), relief: 2 });
    expect.soft(views.list().map((each) => isShown(each, views.present()))).toEqual([true, false]);

    views.move(2, -1);
    views.move(2, -1);
    views.put(2);
    expect.soft(names()).toEqual(['2 Ford', '1 Ridge']);
    expect.soft(views.list()[0]?.view).toEqual(views.list()[1]?.view);
    document.undo();
    document.undo();
    document.undo();
    expect.soft(names()).toEqual(['1 Ridge']);
    views.keep('Bridge');
    expect.soft(names()).toEqual(['1 Ridge', '3 Bridge']);

    const written = MAP_PART.write(document.get(MAP_PART));
    const read = written && MAP_PART.read(written.data);
    expect.soft(read).toEqual({ ok: true, value: document.get(MAP_PART) });

    // A map that stands oddly is saved all the same.
    stand({
      center: { latDeg: 91, lonDeg: -181 },
      zoom: -1,
      bearingDeg: 719.999_9,
      pitchDeg: 99,
      relief: 9,
    });
    views.keep('z'.repeat(999));
    const odd = MAP_PART.write(document.get(MAP_PART));
    expect.soft(odd && MAP_PART.read(odd.data).ok).toBe(true);
  },
);

test(
  'an opened project is shown from where it was left, once its own pack is on the map',
  { tags: ['hot:view'] },
  () => {
    const { map, stand, where, document } = setUp();
    let onMap: string | null = 'here';
    const store = createStore<{ openings: number; pack: { id: string } | null }>()(() => ({
      openings: 0,
      pack: null,
    }));
    const project = { document, store } as unknown as MapProject;
    const { packChanged } = keepPresentView(
      map,
      project,
      () => onMap,
      () => false,
    );

    stand(pose(24.3));
    expect.soft(document.get(MAP_PART).view?.lonE8).toBe(2_430_000_000);
    expect.soft(document.store.getState()).toMatchObject({ canUndo: false, work: 0 });

    const left = { ...document.get(MAP_PART), view: { ...document.get(MAP_PART).view } };
    left.view.lonE8 = 2_550_000_000;
    document.load(new Map([[MAP_PART.path, left]]));
    store.setState({ openings: 1, pack: { id: 'there' } });
    stand(pose(24.4));
    expect.soft(document.get(MAP_PART).view?.lonE8).toBe(2_550_000_000);

    // Its pack comes, and the map first shows all of it.
    onMap = 'there';
    stand(pose(25));
    packChanged();
    expect.soft(where()).toEqual(pose(25.5));
    stand(pose(25.6));
    expect.soft(document.get(MAP_PART).view?.lonE8).toBe(2_560_000_000);
  },
);
