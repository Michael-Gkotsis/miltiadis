import { lazy, Suspense, useSyncExternalStore, type ReactNode } from 'react';
import { PlanPage } from '@/pages/plan/index.ts';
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
  readonly onExportDiagnostics: () => void;
  readonly onOpenDiagnostics: () => void;
  /** The terrain pack's part of the page. */
  readonly pack: ReactNode;
}

export function MapHost(props: MapHostProps) {
  const { host, onExportDiagnostics, onOpenDiagnostics, pack } = props;
  const { graphics, map, failure } = useSyncExternalStore(
    host.store.subscribe,
    host.store.getState,
  );
  if (failure !== null) throw failure; // to the error boundary around this component
  return (
    <ErrorBoundary>
      <PlanPage
        map={map}
        onOpenDiagnostics={onOpenDiagnostics}
        pack={pack}
        blocker={
          graphics.kind === 'blocked' ? (
            <Suspense fallback={null}>
              <NoGraphics onRetry={host.retry} onExport={onExportDiagnostics} />
            </Suspense>
          ) : null
        }
        notice={
          graphics.kind === 'software' && graphics.isWarningShown ? (
            <Suspense fallback={null}>
              <SoftwareWarning onDismiss={host.dismissWarning} />
            </Suspense>
          ) : null
        }
      />
    </ErrorBoundary>
  );
}
