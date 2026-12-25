/**
 * Which versions of a project stay (`docs/plans/map-projects.md` section 5).
 *
 * @remarks
 * Owns: `versionsToDrop`.
 * Does not own: when a version is made and where it lies (`project-store.ts`).
 * Runs in: Electron main.
 */

/** What decides whether a version stays. */
export interface VersionAge {
  /** Its number; a later version has a higher one, whatever the clock said. */
  readonly n: number;
  readonly savedAtMs: number;
  /** Null for one that the application made by itself. */
  readonly name: string | null;
}

/** How many of the latest automatic versions stay. */
const LATEST = 50;
/** For how many days the last automatic version of a day stays. */
const DAYS = 60;
const DAY_MS = 86_400_000;

/**
 * The numbers of the versions that go: automatic ones that are neither among the latest 50 nor the last of
 * one of the past 60 days (days of UTC). One that a planner named never goes.
 */
export function versionsToDrop(versions: readonly VersionAge[], nowMs: number): readonly number[] {
  const automatic = versions.filter(({ name }) => name === null).sort((a, b) => b.n - a.n);
  const days = new Set<number>();
  return automatic
    .filter(({ savedAtMs }, i) => {
      const day = Math.floor(savedAtMs / DAY_MS);
      const isLastOfDay = !days.has(day);
      days.add(day);
      return i >= LATEST && !(isLastOfDay && nowMs - savedAtMs <= DAYS * DAY_MS);
    })
    .map(({ n }) => n);
}
