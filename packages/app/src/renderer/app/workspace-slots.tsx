import { lazy, Suspense, type ReactNode } from 'react';
import type { PackStore } from '@/entities/terrain-pack/index.ts';
import type { PlanSlots } from '@/pages/plan/index.ts';
import type { Api } from '@/shared/api/index.ts';
import type { MapAdapter } from '@/shared/map-adapter/index.ts';
import type { TerrainClient } from '@/shared/worker-client/index.ts';
import { ErrorBoundary } from './error-boundary.tsx';

/** What every part round the map is given. */
export interface WorkspaceProps {
  readonly map: MapAdapter | null;
  readonly packs: PackStore;
  readonly terrain: TerrainClient;
  readonly api: Api;
}

const chrome = () => import('./workspace-chrome.ts');
const LayersPanel = lazy(() => chrome().then((loaded) => ({ default: loaded.LayersPanel })));
const MapControls = lazy(() => chrome().then((loaded) => ({ default: loaded.MapControls })));
const ScaleBar = lazy(() => chrome().then((loaded) => ({ default: loaded.ScaleBar })));
const StatusBar = lazy(() => chrome().then((loaded) => ({ default: loaded.StatusBar })));
const TerrainResults = lazy(() => chrome().then((loaded) => ({ default: loaded.TerrainResults })));
const WorkspaceMessages = lazy(() =>
  chrome().then((loaded) => ({ default: loaded.WorkspaceMessages })),
);
const ToolRail = lazy(() => chrome().then((loaded) => ({ default: loaded.ToolRail })));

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
export function workspaceSlots(props: WorkspaceProps): PlanSlots {
  return {
    panel: slot(<LayersPanel {...props} />),
    toolRail: slot(<ToolRail {...props} />),
    controls: slot(<MapControls {...props} />),
    results: slot(<TerrainResults {...props} />),
    scale: slot(<ScaleBar {...props} />),
    statusBar: slot(<StatusBar {...props} />),
  };
}
