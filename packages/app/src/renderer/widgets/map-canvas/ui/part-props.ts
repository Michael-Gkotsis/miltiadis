import type { PackStore } from '@/entities/terrain-pack/index.ts';
import type { Api } from '@/shared/api/index.ts';
import type { MapAdapter } from '@/shared/map-adapter/index.ts';

/** What a part that stands on the map is given. */
export interface MapPartProps {
  /** `null` while the map is loading. */
  readonly map: MapAdapter | null;
  readonly packs: PackStore;
  readonly api: Api;
}
