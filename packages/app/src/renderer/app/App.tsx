import type { i18n as I18n } from 'i18next';
import { useState } from 'react';
import type { PackStore } from '@/entities/terrain-pack/index.ts';
import type { ProjectWindows } from '@/features/manage-projects/index.ts';
import type { Api } from '@/shared/api/index.ts';
import type { OverlaySetting } from '@/shared/config/index.ts';
import type { GpuCheck } from '@/shared/gpu-probe/index.ts';
import { createGuideDoor, GuideDoorProvider } from '@/shared/guide-door/index.ts';
import type { KernelCheck } from '@/shared/kernels/index.ts';
import type { PerfStats } from '@/shared/perf/index.ts';
import type { TerrainClient } from '@/shared/worker-client/index.ts';
import type { Diagnostics } from '@/widgets/diagnostics-panel/index.ts';
import { PerfOverlay } from '@/widgets/perf-overlay/index.ts';
import { DiagnosticsHost } from './diagnostics-host.tsx';
import { ErrorBoundary } from './error-boundary.tsx';
import { MapHost } from './map-host/map-host.tsx';
import type { MapHost as Host } from './map-host/host-store.ts';
import { LocaleProvider } from './locale-provider.tsx';
import type { BackgroundFaults } from './notices/background-faults.ts';
import { MapNotices } from './notices/map-notices.tsx';
import type { Report } from './report.ts';
import { workspaceSlots } from './workspace-slots.tsx';

interface AppProps {
  readonly host: Host;
  readonly i18n: I18n;
  readonly api: Api;
  readonly report: Report;
  readonly diagnostics: Diagnostics;
  readonly overlay: OverlaySetting;
  readonly stats: PerfStats;
  readonly kernels: KernelCheck;
  readonly gpu: GpuCheck;
  readonly packs: PackStore;
  readonly terrain: TerrainClient;
  readonly project: Promise<ProjectWindows>;
  readonly faults: BackgroundFaults;
  readonly onExportDiagnostics: () => void;
}

export function App(props: AppProps) {
  const { host, i18n, api, report, diagnostics, overlay, stats, kernels, gpu } = props;
  const { packs, terrain, project, faults, onExportDiagnostics } = props;
  const [door] = useState(createGuideDoor);
  return (
    <LocaleProvider i18n={i18n}>
      {/* Its own boundary, so a failure of the dialog leaves the map; first, so it is seen. */}
      <ErrorBoundary onReload={diagnostics.close}>
        <DiagnosticsHost
          host={host}
          api={api}
          report={report}
          diagnostics={diagnostics}
          overlay={overlay}
          kernels={kernels}
          gpu={gpu}
        />
      </ErrorBoundary>
      <ErrorBoundary
        onReload={() => {
          overlay.set(false);
        }}
      >
        <PerfOverlay
          setting={overlay}
          stats={stats}
          kernels={kernels}
          gpu={gpu}
          terrain={terrain}
        />
      </ErrorBoundary>
      <ErrorBoundary onReload={host.retry}>
        <GuideDoorProvider door={door}>
          <MapHost
            host={host}
            settings={api.settings}
            onExportDiagnostics={onExportDiagnostics}
            onOpenDiagnostics={diagnostics.open}
            notices={
              <MapNotices
                api={api}
                packs={packs}
                faults={faults}
                onOpenDiagnostics={diagnostics.open}
              />
            }
            workspace={(map) => workspaceSlots({ map, packs, terrain, api }, project)}
          />
        </GuideDoorProvider>
      </ErrorBoundary>
    </LocaleProvider>
  );
}
