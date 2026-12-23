import type { i18n as I18n } from 'i18next';
import type { PackStore } from '@/entities/terrain-pack/index.ts';
import type { Api } from '@/shared/api/index.ts';
import type { OverlaySetting } from '@/shared/config/index.ts';
import type { GpuCheck } from '@/shared/gpu-probe/index.ts';
import type { KernelCheck } from '@/shared/kernels/index.ts';
import type { PerfStats } from '@/shared/perf/index.ts';
import type { Diagnostics } from '@/widgets/diagnostics-panel/index.ts';
import { PerfOverlay } from '@/widgets/perf-overlay/index.ts';
import { DiagnosticsHost } from './diagnostics-host.tsx';
import { ErrorBoundary } from './error-boundary.tsx';
import { MapHost } from './map-host/map-host.tsx';
import type { MapHost as Host } from './map-host/host-store.ts';
import { OpenPackHost } from './open-pack-host.tsx';
import { LocaleProvider } from './locale-provider.tsx';
import type { Report } from './report.ts';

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
  readonly onExportDiagnostics: () => void;
}

export function App(props: AppProps) {
  const { host, i18n, api, report, diagnostics, overlay, stats, kernels, gpu } = props;
  const { packs, onExportDiagnostics } = props;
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
        <PerfOverlay setting={overlay} stats={stats} kernels={kernels} gpu={gpu} />
      </ErrorBoundary>
      <ErrorBoundary onReload={host.retry}>
        <MapHost
          host={host}
          onExportDiagnostics={onExportDiagnostics}
          onOpenDiagnostics={diagnostics.open}
          pack={
            // Its own boundary, so a failure here leaves the map.
            <ErrorBoundary>
              <OpenPackHost api={api} packs={packs} />
            </ErrorBoundary>
          }
        />
      </ErrorBoundary>
    </LocaleProvider>
  );
}
