# entities/map-project

The open project: what a planner made on the map, undo and redo for all of it, and saving it after every
change (`docs/plans/map-projects.md`, M02-T123).
- `model/groups.ts`: the groups that drawings and kept lines are sorted into, the entry `groups.json`
  ([ADR-0090](../../../../../../docs/decisions/0090-an-icon-strip-one-panel-and-groups-in-the-project.md)).

## Public interface
- `createMapProject(projects, parts)`: the project of a window. `document` holds the content; `open`,
  `openFile`, `startNew`, `openVersion` and `goBack` turn to another content once the present one is saved;
  `store` says how the last save went. `app/` makes one and hands it down.
- `ProjectPart<S>`: what a feature brings to have something saved and undone: the path of its entry, `write`
  and `read`, and `settle` for what an undo must leave alone (a counter of ids, a view).
- `document.change(part, recipe, gesture?)` is the one way to change content. `inOneStep` joins changes,
  `note` saves something that is no step.

- `savedView(pose)`, `poseOf(view)`, `isSameView(a, b)`: a view between the camera and its saved form.

## Invariants
- Undoing every step gives the first state back, but for the counters of ids, which never go back: a video
  or a file may name an id. Proved by `model/map-project.test.ts`.
- A project is never left while a change of it is not on the disk.

## Must not import
`features`, `widgets`, `pages`, `app`. A part of a feature is passed in by `app/`.
