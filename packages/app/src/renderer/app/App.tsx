import type { i18n as I18n } from 'i18next';
import type { Api } from '@/shared/api/index.ts';
import type { Diagnostics } from '@/widgets/diagnostics-panel/index.ts';
import { DiagnosticsHost } from './diagnostics-host.tsx';
import { ErrorBoundary } from './error-boundary.tsx';
import { MapHost } from './map-host/map-host.tsx';
import type { MapHost as Host } from './map-host/host-store.ts';
import { LocaleProvider } from './locale-provider.tsx';
import type { Report } from './report.ts';

interface AppProps {
  readonly host: Host;
  readonly i18n: I18n;
  readonly api: Api;
  readonly report: Report;
  readonly diagnostics: Diagnostics;
  readonly onExportDiagnostics: () => void;
}

export function App({ host, i18n, api, report, diagnostics, onExportDiagnostics }: AppProps) {
  return (
    <LocaleProvider i18n={i18n}>
      {/* Its own boundary, so a failure of the dialog leaves the map; first, so it is seen. */}
      <ErrorBoundary onReload={diagnostics.close}>
        <DiagnosticsHost host={host} api={api} report={report} diagnostics={diagnostics} />
      </ErrorBoundary>
      <ErrorBoundary onReload={host.retry}>
        <MapHost
          host={host}
          onExportDiagnostics={onExportDiagnostics}
          onOpenDiagnostics={diagnostics.open}
        />
      </ErrorBoundary>
    </LocaleProvider>
  );
}
