/**
 * The open project: what a planner made on the map, its undo, and saving it
 * (`docs/plans/map-projects.md`).
 *
 * @remarks
 * Owns: the public API of the `map-project` slice: `createMapProject` with its document
 * (`createProjectDocument` alone is for the tests of a part), and `ProjectPart`, by which a feature brings
 * what it wants saved and undone; and the groups, which the members of more than one feature are sorted into.
 * Does not own: the windows for projects and versions, or what each part holds.
 * Runs in: Electron renderer.
 *
 * A feature adds a part in three steps: a schema of the entry in `@miltiadis/domain`, a `ProjectPart` that
 * writes and reads it, and the part in the list that `app/` hands to `createMapProject`.
 */
export type {
  AnyProjectPart,
  DocumentState,
  ProjectDocument,
  ProjectPart,
} from './model/document.ts';
export { createProjectDocument } from './model/document.ts';
export { heldPoseOf, isSameView, poseOf, savedView } from './lib/saved-view.ts';
export { createGroups, GROUPS_PART, type Group, type Groups } from './model/groups.ts';
export { createMapProject, TITLE } from './model/map-project.ts';
export type {
  MapProject,
  MapProjectState,
  ProjectPack,
  ProjectTitle,
  SaveState,
} from './model/map-project.ts';
