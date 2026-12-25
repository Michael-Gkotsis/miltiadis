import type { Settings } from '@miltiadis/domain';
import { lazy, Suspense, useSyncExternalStore, type ReactNode } from 'react';
import { PlanPage, type PlanSlots } from '@/pages/plan/index.ts';
import type { MapAdapter } from '@/shared/map-adapter/index.ts';
import { ErrorBoundary } from '../error-boundary.tsx';
import type { MapHost as Host } from './host-store.ts';

// The messages of a computer without graphics acceleration, loaded only there: they and the
// components they draw with stay out of the entry chunk.
const NoGraphics = lazy(() =>
  import('./no-graphics.tsx').then((loaded) => ({ default: loaded.NoGraphics })),
);
const SoftwareWarning = lazy(() =>
  import('./software-warning.tsx').then((loaded) => ({ default: loaded.SoftwareWarning })),
);

interface MapHostProps {
  readonly host: Host;
  readonly settings: Settings;
  readonly onExportDiagnostics: () => void;
  readonly onOpenDiagnostics: () => void;
  /** Messages over the top of the map, above the warning about the graphics. */
  readonly notices: ReactNode;
  /** The parts round the map, for the map as it is now. */
  readonly workspace: (map: MapAdapter | null) => PlanSlots;
  /** Puts another page in the place of this one while that is open. */
  readonly pages: (map: MapAdapter | null, plan: ReactNode) => ReactNode;
}

export function MapHost(props: MapHostProps) {
  const { host, settings, onExportDiagnostics, onOpenDiagnostics, notices, workspace, pages } =
    props;
  const { graphics, map, failure } = useSyncExternalStore(
    host.store.subscribe,
    host.store.getState,
  );
  if (failure !== null) throw failure; // to the error boundary around this component
  const plan = (
    <PlanPage
      map={map}
      settings={settings}
      onOpenDiagnostics={onOpenDiagnostics}
      slots={workspace(map)}
      blocker={
        graphics.kind === 'blocked' ? (
          <Suspense fallback={null}>
            <NoGraphics onRetry={host.retry} onExport={onExportDiagnostics} />
          </Suspense>
        ) : null
      }
      notice={
        <>
          {notices}
          {graphics.kind === 'software' && graphics.isWarningShown ? (
            <Suspense fallback={null}>
              <SoftwareWarning onDismiss={host.dismissWarning} />
            </Suspense>
          ) : null}
        </>
      }
    />
  );
  return <ErrorBoundary>{graphics.kind === 'blocked' ? plan : pages(map, plan)}</ErrorBoundary>;
}
