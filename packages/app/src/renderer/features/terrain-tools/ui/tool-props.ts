import type { Api } from '@/shared/api/index.ts';
import type { MapAdapter } from '@/shared/map-adapter/index.ts';
import type { TerrainClient } from '@/shared/worker-client/index.ts';
import type { WayOn } from './edge-notice.tsx';

/** What every part of the feature is given. */
export interface TerrainToolsProps {
  readonly map: MapAdapter;
  readonly terrain: TerrainClient;
  readonly api: Pick<Api, 'settings'>;
}

/** A card of an answer that a place off the pack leaves without one. */
export interface AnswerCardProps extends TerrainToolsProps {
  readonly wayOn: WayOn;
}

/** The cards of a section can also save it. */
export interface SectionCardProps extends TerrainToolsProps {
  readonly api: Pick<Api, 'settings' | 'export'>;
  /** The marking of the project, which every picture carries; empty for none. */
  readonly markingOf: () => string;
}
