import { useSyncExternalStore } from 'react';
import { PlanPage } from '@/pages/plan/index.ts';
import { ErrorBoundary } from '../error-boundary.tsx';
import type { MapHost as Host } from './host-store.ts';
import { NoGraphics } from './no-graphics.tsx';
import { SoftwareWarning } from './software-warning.tsx';

interface MapHostProps {
  readonly host: Host;
  readonly onExportDiagnostics: () => void;
  readonly onOpenDiagnostics: () => void;
}

export function MapHost({ host, onExportDiagnostics, onOpenDiagnostics }: MapHostProps) {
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
        blocker={
          graphics.kind === 'blocked' ? (
            <NoGraphics onRetry={host.retry} onExport={onExportDiagnostics} />
          ) : null
        }
        notice={
          graphics.kind === 'software' && graphics.isWarningShown ? (
            <SoftwareWarning onDismiss={host.dismissWarning} />
          ) : null
        }
      />
    </ErrorBoundary>
  );
}
