import { createContext, use, useEffect, type ReactNode } from 'react';
import type { GuideDoor, GuideState } from './guide-door.ts';

const DoorContext = createContext<GuideDoor | null>(null);

interface GuideDoorProviderProps {
  readonly door: GuideDoor;
  readonly children: ReactNode;
}

export function GuideDoorProvider({ door, children }: GuideDoorProviderProps) {
  return <DoorContext value={door}>{children}</DoorContext>;
}

/** The door of the window; null where there is no guide, such as in a test of one component. */
export const useGuideDoor = (): GuideDoor | null => use(DoorContext);

/** Offers actions to the chapters while the component is there. `offers` must keep its identity. */
export function useGuideOffers(offers: GuideState['offers']): void {
  const door = useGuideDoor();
  useEffect(() => door?.offer(offers), [door, offers]);
}
