import { useSyncExternalStore } from 'react';
import type { Api } from '@/shared/api/index.ts';
import type { OverlaySetting } from '@/shared/config/index.ts';
import type { GpuCheck } from '@/shared/gpu-probe/index.ts';
import type { KernelCheck } from '@/shared/kernels/index.ts';
import { DiagnosticsPanel, type Diagnostics } from '@/widgets/diagnostics-panel/index.ts';
import type { MapHost as Host } from './map-host/host-store.ts';
import type { Report } from './report.ts';

interface DiagnosticsHostProps {
  readonly host: Host;
  readonly api: Api;
  readonly report: Report;
  readonly diagnostics: Diagnostics;
  readonly overlay: OverlaySetting;
  readonly kernels: KernelCheck;
  readonly gpu: GpuCheck;
}

/** The diagnostics dialog, given the one map and the reporter. */
export function DiagnosticsHost(props: DiagnosticsHostProps) {
  const { host, api, report, diagnostics, overlay, kernels, gpu } = props;
  const { graphics, map } = useSyncExternalStore(host.store.subscribe, host.store.getState);
  return (
    <DiagnosticsPanel
      diagnostics={diagnostics}
      api={api}
      overlay={overlay}
      kernels={kernels}
      gpu={gpu}
      map={graphics.kind === 'blocked' ? null : map}
      isBlocked={graphics.kind === 'blocked'}
      onError={report.error}
      onFault={report.fault}
    />
  );
}
