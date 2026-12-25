import { lazy, Suspense, use, type ReactNode } from 'react';
import type { PackStore } from '@/entities/terrain-pack/index.ts';
import type { PlanSlots } from '@/pages/plan/index.ts';
import type { Api } from '@/shared/api/index.ts';
import type { MapAdapter } from '@/shared/map-adapter/index.ts';
import type { TerrainClient } from '@/shared/worker-client/index.ts';
import type { ProjectDeps, WindowProject } from './project/start-project.ts';
import { ErrorBoundary } from './error-boundary.tsx';

/** What every part round the map is given. */
export interface WorkspaceProps {
  readonly map: MapAdapter | null;
  readonly packs: PackStore;
  readonly terrain: TerrainClient;
  readonly api: Api;
}

/** What the parts of the project are given. */
interface ProjectProps {
  readonly packs: PackStore;
  readonly api: Api;
  readonly project: Promise<WindowProject>;
}

const chrome = () => import('./workspace-chrome.ts');
const SidePanel = lazy(() => chrome().then((loaded) => ({ default: loaded.SidePanel })));
const MapControls = lazy(() => chrome().then((loaded) => ({ default: loaded.MapControls })));
const ScaleBar = lazy(() => chrome().then((loaded) => ({ default: loaded.ScaleBar })));
const StatusBar = lazy(() => chrome().then((loaded) => ({ default: loaded.StatusBar })));
const TerrainResults = lazy(() => chrome().then((loaded) => ({ default: loaded.TerrainResults })));
const WorkspaceMessages = lazy(() =>
  chrome().then((loaded) => ({ default: loaded.WorkspaceMessages })),
);
const MapOverlays = lazy(() => chrome().then((loaded) => ({ default: loaded.MapOverlays })));
const ToolRail = lazy(() => chrome().then((loaded) => ({ default: loaded.ToolRail })));

/**
 * The project of the window. It comes with the parts round the map, so that what it needs stays out of the
 * entry chunk; call it once.
 */
export const loadProject = (deps: ProjectDeps): Promise<WindowProject> =>
  chrome().then((loaded) => loaded.startProject(deps));

const TopBar = lazy(() => chrome().then((loaded) => ({ default: loaded.TopBar })));
const VersionsPanel = lazy(() => chrome().then((loaded) => ({ default: loaded.VersionsPanel })));
const MessagesOfProject = lazy(() =>
  chrome().then((loaded) => ({ default: loaded.MessagesOfProject })),
);

function Bar({ project, packs, api }: ProjectProps) {
  const { windows, exchange } = use(project);
  return <TopBar windows={windows} exchange={exchange} packs={packs} api={api} />;
}

function Panel({ project, ...props }: WorkspaceProps & Pick<ProjectProps, 'project'>) {
  return <SidePanel {...props} views={use(project).views} />;
}

function Results({ project, ...props }: WorkspaceProps & Pick<ProjectProps, 'project'>) {
  return <TerrainResults {...props} markingOf={use(project).markingOf} />;
}

function Versions({ project }: ProjectProps) {
  return <VersionsPanel windows={use(project).windows} />;
}

function Messages({ project, packs }: ProjectProps) {
  return <MessagesOfProject project={use(project)} packs={packs} />;
}

/** One part with a boundary of its own, so that its failure leaves the map and the other parts. */
function slot(part: ReactNode): ReactNode {
  return (
    <ErrorBoundary>
      <Suspense fallback={null}>
        <WorkspaceMessages>{part}</WorkspaceMessages>
      </Suspense>
    </ErrorBoundary>
  );
}

/** The parts of the Plan page's workspace, loaded once the shell is up. */
export function workspaceSlots(props: WorkspaceProps, project: Promise<WindowProject>): PlanSlots {
  const ofProject = { project, packs: props.packs, api: props.api };
  return {
    topBar: slot(<Bar {...ofProject} />),
    side: slot(<Versions {...ofProject} />),
    messages: slot(<Messages {...ofProject} />),
    panel: slot(<Panel {...props} project={project} />),
    toolRail: slot(<ToolRail {...props} />),
    controls: slot(<MapControls {...props} />),
    over: slot(<MapOverlays {...props} />),
    results: slot(<Results {...props} project={project} />),
    scale: slot(<ScaleBar {...props} />),
    statusBar: slot(<StatusBar {...props} />),
  };
}
