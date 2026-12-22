import { ErrorBoundary } from './error-boundary.tsx';
import { MapHost } from './map-host/map-host.tsx';
import type { MapHost as Host } from './map-host/host-store.ts';

interface AppProps {
  readonly host: Host;
}

export function App({ host }: AppProps) {
  return (
    <ErrorBoundary onReload={host.retry}>
      <MapHost host={host} />
    </ErrorBoundary>
  );
}
