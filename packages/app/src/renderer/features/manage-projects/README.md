# features/manage-projects

What a planner does with whole projects: finding one, opening, copying, naming and deleting it, going back
to a version, and saving to a `.miltiadis` file. The design is `docs/plans/map-projects.md`.

- `model/project-windows.ts`: the one model. It runs one action at a time, holds the reason of a refusal, and
  keeps the application open until the last change is on the disk.
- `ui/`: the rows of the card Project, the name of the project in the bar, the windows, the versions at the right of the map, the mark
  that says whether the last change is saved, and the messages over the map.
- `lib/when.ts`: "today", "yesterday" and dates.

A copy of a project is made by main out of a version, so that entries this application does not know are
copied too.

## Public interface
`createProjectWindows(projects, project)`, `ProjectRows`, `ProjectName`, `ProjectWindow`, `VersionsPanel`, `SaveMark`,
`ProjectMessages`.

## Must not import
`pages`, `widgets`, `app`, another feature.
