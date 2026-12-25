/**
 * The parts that stand round the map, as one chunk (M1 plan 8).
 *
 * @remarks
 * Owns: what that chunk holds. `workspace-slots.tsx` loads it with a dynamic import, so that these
 * parts, their messages and React Aria stay out of the entry chunk.
 * Does not own: where they stand (`pages/plan`) or the parts themselves (`widgets/`).
 * Runs in: Electron renderer.
 */
export { Guide } from '@/features/guide/index.ts';
export { VersionsPanel } from '@/features/manage-projects/index.ts';
export {
  MapControls,
  MapOverlays,
  ScaleBar,
  TerrainResults,
  ToolRail,
} from '@/widgets/map-canvas/index.ts';
export { SidePanel } from '@/widgets/side-panel/index.ts';
export { StatusBar } from '@/widgets/status-bar/index.ts';
export { TopBar } from '@/widgets/top-bar/index.ts';
export { MessagesOfProject } from './project/messages-of-project.tsx';
export { StudioPage } from '@/pages/studio/index.ts';
export { startProject } from './project/start-project.ts';
export { WorkspaceMessages } from './workspace-messages.tsx';
