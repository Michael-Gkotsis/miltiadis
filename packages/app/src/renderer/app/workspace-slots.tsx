import type { Settings } from '@miltiadis/domain';
import {
  lazy,
  Suspense,
  use,
  useEffect,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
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
type PartName = Exclude<keyof Awaited<ReturnType<typeof chrome>>, 'startProject'>;
/** A part by its name; once for all, since every byte here is in the entry chunk. */
const part = <Name extends PartName>(name: Name) =>
  lazy(() => chrome().then((loaded) => ({ default: loaded[name] })));

const SidePanel = part('SidePanel');
const MapControls = part('MapControls');
const ScaleBar = part('ScaleBar');
const StatusBar = part('StatusBar');
const TerrainResults = part('TerrainResults');
const WorkspaceMessages = part('WorkspaceMessages');
const MapOverlays = part('MapOverlays');
const ToolRail = part('ToolRail');

/**
 * The project of the window. It comes with the parts round the map, so that what it needs stays out of the
 * entry chunk; call it once.
 */
export const loadProject = (deps: ProjectDeps): Promise<WindowProject> =>
  chrome().then((loaded) => loaded.startProject(deps));

const TopBar = part('TopBar');
const StudioPage = part('StudioPage');
const VersionsPanel = part('VersionsPanel');
const Guide = part('Guide');
const MessagesOfProject = part('MessagesOfProject');

function Bar({ project, packs, api }: ProjectProps) {
  const { windows, exchange, print, pictures, studio } = use(project);
  return <TopBar {...{ windows, exchange, print, pictures, studio, packs, api }} />;
}

function Panel({ project, ...props }: WorkspaceProps & Pick<ProjectProps, 'project'>) {
  const { views, sheets, placing } = use(project);
  return <SidePanel {...props} {...{ views, sheets, placing }} />;
}

function Status({ project, ...props }: WorkspaceProps & Pick<ProjectProps, 'project'>) {
  return <StatusBar {...props} sheets={use(project).sheets} />;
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

interface PagesProps {
  readonly map: MapAdapter | null;
  readonly settings: Settings;
  readonly project: Promise<WindowProject>;
  /** The Plan page. */
  readonly children: ReactNode;
}

const never = () => () => undefined;

/** The studio while it is open, else the Plan page. The one map moves to the page that is shown. */
export function Pages({ map, settings, project, children }: PagesProps) {
  // Not `use`: the Plan page is there before the project is.
  const [loaded, setLoaded] = useState<WindowProject | null>(null);
  useEffect(() => {
    let isGone = false;
    // A failure is shown by the parts of the page that need the project.
    void project.then(
      (ready) => {
        if (!isGone) setLoaded(ready);
      },
      () => undefined,
    );
    return () => {
      isGone = true;
    };
  }, [project]);
  const isOpen = useSyncExternalStore(
    loaded?.studio.store.subscribe ?? never,
    () => loaded?.studio.store.getState().isOpen === true,
  );
  if (!isOpen || loaded === null || map === null) return children;
  const { studio, saving, windows } = loaded;
  return slot(
    <StudioPage
      map={map}
      settings={settings}
      studio={studio}
      saving={saving}
      onSaveProject={() => void windows.saveFile()}
    />,
  );
}

/** The parts of the Plan page's workspace, loaded once the shell is up. */
export function workspaceSlots(props: WorkspaceProps, project: Promise<WindowProject>): PlanSlots {
  const ofProject = { project, packs: props.packs, api: props.api };
  return {
    topBar: slot(<Bar {...ofProject} />),
    side: (
      <>
        {slot(<Versions {...ofProject} />)}
        {slot(<Guide />)}
      </>
    ),
    messages: slot(<Messages {...ofProject} />),
    panel: slot(<Panel {...props} project={project} />),
    toolRail: slot(<ToolRail {...props} />),
    controls: slot(<MapControls {...props} />),
    over: slot(<MapOverlays {...props} />),
    results: slot(<Results {...props} project={project} />),
    scale: slot(<ScaleBar {...props} />),
    statusBar: slot(<Status {...props} project={project} />),
  };
}
