/**
 * Projects as a whole and their versions: what can be done with them, the windows, the versions at the right
 * of the map and the messages (`docs/plans/map-projects.md` sections 4 and 5).
 *
 * @remarks
 * Owns: the public API of the `manage-projects` slice.
 * Does not own: the content of the open project (`entities/map-project`), or where its parts stand
 * (`widgets/top-bar`, `pages/plan`).
 * Runs in: Electron renderer, in the chunk of the workspace's parts.
 */
export { createProjectWindows } from './model/project-windows.ts';
export type { ProjectWindows } from './model/project-windows.ts';
export { ProjectName } from './ui/project-name.tsx';
export { ProjectRows } from './ui/project-rows.tsx';
export { ProjectMessages } from './ui/project-messages.tsx';
export { ProjectWindows as ProjectWindow } from './ui/project-windows.tsx';
export { SaveMark } from './ui/save-mark.tsx';
export { VersionsPanel } from './ui/versions-panel.tsx';
