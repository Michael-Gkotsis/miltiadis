import { useCallback, useSyncExternalStore } from 'react';

/** What of the map this reads; not the adapter itself, whose module brings MapLibre with it. */
interface RaisedMap {
  readonly relief: {
    readonly get: () => number | null;
    readonly canRaise: () => boolean;
    readonly onChange: (onChange: () => void) => () => void;
  };
}

/** Whether the ground of the map is raised, how many times its height, and whether it can be. */
export function useRelief(map: RaisedMap | null): {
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
