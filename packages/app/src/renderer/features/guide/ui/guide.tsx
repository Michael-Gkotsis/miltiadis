import { lazy, Suspense, useSyncExternalStore } from 'react';
import { useGuideDoor, type GuideDoor } from '@/shared/guide-door/index.ts';

/** The chapters and what shows them, loaded when the guide is first opened. */
const OpenGuide = lazy(() =>
  import('./open-guide.tsx').then((loaded) => ({ default: loaded.OpenGuide })),
);

function WhileOpen({ door }: { readonly door: GuideDoor }) {
  const isOpen = useSyncExternalStore(
    door.store.subscribe,
    () => door.store.getState().mode !== 'closed' || door.store.getState().over !== null,
  );
  if (!isOpen) return null;
  return (
    <Suspense fallback={null}>
      <OpenGuide door={door} />
    </Suspense>
  );
}

/** The guide: beside the map, where it stands, or over the whole window. Nothing while it is closed. */
export function Guide() {
  const door = useGuideDoor();
  return door === null ? null : <WhileOpen door={door} />;
}
