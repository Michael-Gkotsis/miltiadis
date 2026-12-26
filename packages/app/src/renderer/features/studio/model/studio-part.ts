/**
 * The videos of the studio as a part of the project, in the entry `studio.json` (M2 plan 1.11, T105).
 *
 * @remarks
 * Owns: `STUDIO_PART`. The videos are held as they are saved, in whole numbers, so that a video that was not
 * touched is saved with the same bytes.
 * Does not own: the shape of the entry (`@miltiadis/domain`) or changing the videos (`videos.ts`).
 * Runs in: Electron renderer, without the DOM.
 */
import {
  ok,
  parseProjectStudio,
  projectStudioEntry,
  studioVersionOf,
  type ProjectStudio,
  type SavedVideo,
} from '@miltiadis/domain';
import type { ProjectPart } from '@/entities/map-project/index.ts';

export interface StudioInProject {
  /** The last number given out to a video, a step or words; none is given twice. */
  readonly lastId: number;
  readonly videos: readonly SavedVideo[];
}

export const STUDIO_PART: ProjectPart<StudioInProject> = {
  path: 'studio.json',
  empty: { lastId: 0, videos: [] },
  write: ({ lastId, videos }) =>
    lastId === 0
      ? null
      : projectStudioEntry({
          kind: 'project-studio',
          schemaVersion: studioVersionOf(videos),
          lastId,
          videos: [...videos],
        } satisfies ProjectStudio),
  read(data) {
    const read = parseProjectStudio(data);
    return read.ok ? ok({ lastId: read.value.lastId, videos: read.value.videos }) : read;
  },
  settle: ({ videos }, { lastId }) => ({ lastId, videos }),
};
