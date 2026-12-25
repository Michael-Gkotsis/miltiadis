/**
 * The views that a planner kept under a name: going to one, and keeping the list, with undo.
 *
 * @remarks
 * Owns: what can be done with the list, and which of them the map shows.
 * Does not own: how a view is saved (`map-part.ts`), undo (`entities/map-project`) or the list on screen
 * (`../ui`).
 * Runs in: Electron renderer.
 */
import { savedText, type SavedMapView } from '@miltiadis/domain';
import {
  isSameView,
  poseOf,
  savedView,
  type ProjectDocument,
} from '@/entities/map-project/index.ts';
import type { MapAdapter } from '@/shared/map-adapter/index.ts';
import { MAP_PART, type MapInProject } from './map-part.ts';

export type NamedView = MapInProject['views'][number];

/** As many as a project takes. */
const MOST_VIEWS = 1000;
const MOST_LETTERS = 200;

export interface NamedViews {
  readonly document: ProjectDocument;
  readonly list: () => readonly NamedView[];
  /** What the map shows now; null without a map. */
  readonly present: () => SavedMapView | null;
  /** Calls `changed` when the map came to rest elsewhere; returns the stop. */
  readonly onPresent: (changed: () => void) => () => void;
  /** The number that a view without a name of its own is offered. */
  readonly nextNumber: () => number;
  /** False when there is no map or no room for more. */
  readonly canKeep: () => boolean;
  /** Keeps what the map shows as the last of the list. */
  readonly keep: (name: string) => void;
  readonly rename: (id: number, name: string) => void;
  /** Puts what the map shows in the place of what the view showed. */
  readonly put: (id: number) => void;
  /** Moves it by `by` places down the list, or up when negative. */
  readonly move: (id: number, by: number) => void;
  readonly remove: (id: number) => void;
  /** Takes the map there. */
  readonly goTo: (id: number) => void;
}

/** The views of the project in `document`, for the map that `mapNow` gives. */
export function createNamedViews(
  document: ProjectDocument,
  mapNow: () => Pick<MapAdapter, 'camera' | 'onMoveEnd' | 'relief'> | null,
): NamedViews {
  const list = (): readonly NamedView[] => document.get(MAP_PART).views;
  const change = (recipe: (views: readonly NamedView[]) => readonly NamedView[]): void => {
    document.change(MAP_PART, (state) => {
      const views = recipe(state.views);
      return views === state.views ? state : { ...state, views };
    });
  };
  const amend = (id: number, fields: Partial<NamedView>): void => {
    change((views) => views.map((each) => (each.id === id ? { ...each, ...fields } : each)));
  };
  const present = (): SavedMapView | null => {
    const map = mapNow();
    return map === null ? null : savedView(map.camera.pose());
  };
  const canKeep = (): boolean => mapNow() !== null && list().length < MOST_VIEWS;
  const nameFrom = (text: string): string => savedText(text.trim(), MOST_LETTERS);

  return {
    document,
    list,
    present,
    canKeep,
    onPresent(changed) {
      const map = mapNow();
      const stops = map === null ? [] : [map.onMoveEnd(changed), map.relief.onChange(changed)];
      return () => {
        for (const stop of stops) stop();
      };
    },
    nextNumber: () => document.get(MAP_PART).lastViewId + 1,
    keep(name) {
      const view = present();
      if (view === null || !canKeep()) return;
      document.change(MAP_PART, (state) => {
        const id = state.lastViewId + 1;
        const views = [...state.views, { id, name: nameFrom(name), view }];
        return { ...state, lastViewId: id, views };
      });
    },
    rename(id, name) {
      amend(id, { name: nameFrom(name) });
    },
    put(id) {
      const view = present();
      if (view !== null) amend(id, { view });
    },
    move(id, by) {
      change((views) => {
        const from = views.findIndex((each) => each.id === id);
        const moved = views[from];
        const to = from + by;
        if (moved === undefined || to < 0 || to >= views.length) return views;
        const others = views.filter((each) => each !== moved);
        return [...others.slice(0, to), moved, ...others.slice(to)];
      });
    },
    remove(id) {
      change((views) => views.filter((each) => each.id !== id));
    },
    goTo(id) {
      const found = list().find((each) => each.id === id);
      if (found !== undefined) mapNow()?.camera.jumpTo(poseOf(found.view));
    },
  };
}

/** Whether `view` is what the map shows. */
export const isShown = ({ view }: NamedView, present: SavedMapView | null): boolean =>
  present !== null && isSameView(view, present);
