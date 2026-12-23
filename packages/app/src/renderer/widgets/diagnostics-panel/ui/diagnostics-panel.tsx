import type { ErrorFacts } from '@miltiadis/domain';
import { lazy, Suspense, useSyncExternalStore } from 'react';
import type { Api } from '@/shared/api/index.ts';
import type { OverlaySetting } from '@/shared/config/index.ts';
import type { GpuCheck } from '@/shared/gpu-probe/index.ts';
import type { KernelCheck } from '@/shared/kernels/index.ts';
import type { MapAdapter } from '@/shared/map-adapter/index.ts';
import type { Diagnostics } from '../model/diagnostics-store.ts';

export interface DiagnosticsPanelProps {
  readonly diagnostics: Diagnostics;
  readonly api: Pick<Api, 'app' | 'probe' | 'diagnostics'>;
  readonly overlay: OverlaySetting;
  readonly kernels: KernelCheck;
  readonly gpu: GpuCheck;
  /** `null` while there is no drawn map to measure. */
  readonly map: MapAdapter | null;
  /** The graphics of this computer cannot draw a map at all. */
  readonly isBlocked: boolean;
  readonly onError: (source: string, error: unknown) => void;
  /** What a probe worker reported. */
  readonly onFault: (source: string, facts: ErrorFacts) => void;
}

const DiagnosticsDialog = lazy(() =>
  import('./diagnostics-dialog.tsx').then((loaded) => ({ default: loaded.DiagnosticsDialog })),
);

/** Shows the dialog while the store says it is open. */
export function DiagnosticsPanel(props: DiagnosticsPanelProps) {
  const { store } = props.diagnostics;
  const isOpen = useSyncExternalStore(store.subscribe, () => store.getState().isOpen);
  if (!isOpen) return null;
  return (
    <Suspense fallback={null}>
      <DiagnosticsDialog {...props} />
    </Suspense>
  );
}
