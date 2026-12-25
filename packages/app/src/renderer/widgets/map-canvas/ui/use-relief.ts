import { useCallback, useSyncExternalStore } from 'react';
import type { MapAdapter } from '@/shared/map-adapter/index.ts';

/** Whether the ground of the map is raised, how many times its height, and whether it can be. */
export function useRelief(map: MapAdapter | null): {
  readonly isRaised: boolean;
  readonly times: number | null;
  readonly canRaise: boolean;
} {
  const subscribe = useCallback(
    (onChange: () => void) => map?.relief.onChange(onChange) ?? (() => undefined),
    [map],
  );
  const times = useSyncExternalStore(subscribe, () => map?.relief.get() ?? null);
  const canRaise = useSyncExternalStore(subscribe, () => map?.relief.canRaise() ?? false);
  return { isRaised: times !== null, times, canRaise };
}
