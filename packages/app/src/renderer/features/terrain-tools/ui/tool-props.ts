import type { Api } from '@/shared/api/index.ts';
import type { MapAdapter } from '@/shared/map-adapter/index.ts';
import type { TerrainClient } from '@/shared/worker-client/index.ts';

/** What every part of the feature is given. */
export interface TerrainToolsProps {
  readonly map: MapAdapter;
  readonly terrain: TerrainClient;
  readonly api: Pick<Api, 'settings'>;
}

/** The cards of a section can also save it. */
export interface SectionCardProps extends TerrainToolsProps {
  readonly api: Pick<Api, 'settings' | 'export'>;
  /** The marking of the project, which every picture carries; empty for none. */
  readonly markingOf: () => string;
}
