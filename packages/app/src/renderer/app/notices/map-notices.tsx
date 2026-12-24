import { lazy, Suspense, useSyncExternalStore, type ReactNode } from 'react';
import type { PackStore } from '@/entities/terrain-pack/index.ts';
import type { Api } from '@/shared/api/index.ts';
import { ErrorBoundary } from '../error-boundary.tsx';
import type { BackgroundFaults } from './background-faults.ts';
import type { UnreadableMapProps } from './unreadable-map.tsx';

// Loaded only when something failed: they and what they draw with stay out of the entry chunk.
const BackgroundFault = lazy(() =>
  import('./background-fault.tsx').then((loaded) => ({ default: loaded.BackgroundFault })),
);
const UnreadableMap = lazy(() =>
  import('./unreadable-map.tsx').then((loaded) => ({ default: loaded.UnreadableMap })),
);

interface MapNoticesProps {
  readonly api: UnreadableMapProps['api'] & Pick<Api, 'app'>;
  readonly packs: PackStore;
  readonly faults: BackgroundFaults;
  readonly onOpenDiagnostics: () => void;
}

/** One message with a boundary of its own, so that its failure leaves the map. */
function notice(message: ReactNode): ReactNode {
  return (
    <ErrorBoundary>
      <Suspense fallback={null}>{message}</Suspense>
    </ErrorBoundary>
  );
}

/** The messages over the map about what stopped working: none while all is well. */
export function MapNotices({ api, packs, faults, onOpenDiagnostics }: MapNoticesProps) {
  const { pack, isUnreadable } = useSyncExternalStore(packs.store.subscribe, packs.store.getState);
  const { isShown } = useSyncExternalStore(faults.store.subscribe, faults.store.getState);
  return (
    <>
      {isShown &&
        notice(
          <BackgroundFault
            onRestart={() => void api.app.restart()}
            onOpenDiagnostics={onOpenDiagnostics}
            onDismiss={faults.dismiss}
          />,
        )}
      {isUnreadable &&
        pack !== null &&
        notice(<UnreadableMap api={api} packs={packs} pack={pack.manifest.name} />)}
    </>
  );
}
