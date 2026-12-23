import { lazy, Suspense, useSyncExternalStore } from 'react';
import type { OverlaySetting } from '@/shared/config/index.ts';
import type { KernelCheck } from '@/shared/kernels/index.ts';
import type { PerfStats } from '@/shared/perf/index.ts';

export interface PerfOverlayProps {
  readonly setting: OverlaySetting;
  readonly stats: PerfStats;
  readonly kernels: KernelCheck;
}

const OverlayPanel = lazy(() =>
  import('./overlay-panel.tsx').then((loaded) => ({ default: loaded.OverlayPanel })),
);

/** Shows the panel while the setting says so. */
export function PerfOverlay(props: PerfOverlayProps) {
  const { store } = props.setting;
  const isShown = useSyncExternalStore(store.subscribe, () => store.getState().isShown === true);
  if (!isShown) return null;
  return (
    <Suspense fallback={null}>
      <OverlayPanel {...props} />
    </Suspense>
  );
}
