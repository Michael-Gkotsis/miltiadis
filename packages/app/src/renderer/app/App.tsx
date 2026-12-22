import type { i18n as I18n } from 'i18next';
import { ErrorBoundary } from './error-boundary.tsx';
import { MapHost } from './map-host/map-host.tsx';
import type { MapHost as Host } from './map-host/host-store.ts';
import { LocaleProvider } from './locale-provider.tsx';

interface AppProps {
  readonly host: Host;
  readonly i18n: I18n;
  readonly onExportDiagnostics: () => void;
}

export function App({ host, i18n, onExportDiagnostics }: AppProps) {
  return (
    <LocaleProvider i18n={i18n}>
      <ErrorBoundary onReload={host.retry}>
        <MapHost host={host} onExportDiagnostics={onExportDiagnostics} />
      </ErrorBoundary>
    </LocaleProvider>
  );
}
