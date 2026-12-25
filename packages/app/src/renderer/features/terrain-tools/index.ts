/**
 * The terrain tools: sight line, height profile, what can be seen from a place, and slopes (M2 plan 8).
 *
 * @remarks
 * Owns: the public API of the `terrain-tools` slice: the buttons, the places for the keyboard, the cards,
 * the switch of the slopes, what heights count from, what kind of ground lies under the pointer, finding a place by its name, the rows of what is kept, its part in the project and the tools of a map, which the menu of a place works too.
 * Does not own: where they stand (`widgets/`), the map (`shared/map-adapter`) or working anything out
 * (`shared/worker-client`).
 * Runs in: Electron renderer.
 */
export { drawnLinesOf, risesOf } from './model/drawn-lines.ts';
export { createAnswerChanges, type AnswerChanges } from './model/changed-answers.ts';
export { keepInProject } from './model/keep-in-project.ts';
export { areasOf } from './model/areas.ts';
export { keepQuestions } from './model/keep-questions.ts';
export { KEPT_PART } from './model/kept-part.ts';
export { terrainToolsOf, type TerrainTools } from './model/terrain-tools.ts';
export { heightOriginOf, zeroMmOf } from './model/height-origin.ts';
export { AreaReadout } from './ui/area-readout.tsx';
export { DrawnFigures } from './ui/drawn-figures.tsx';
export { FoundPlaces, usePlaceSearch, type PlaceSearch } from './ui/found-places.tsx';
export { createKeptArranging, type KeptArranging } from './model/arrange-kept.ts';
export { useKeptRows, type KeptRows } from './ui/use-kept-rows.tsx';
export { OriginChoice } from './ui/origin-choice.tsx';
export { OriginMark } from './ui/origin-mark.tsx';
export { OverviewCard } from './ui/overview-card.tsx';
export { PathCard } from './ui/path-card.tsx';
export { PlaceHandles } from './ui/place-handles.tsx';
export { SectionCard } from './ui/section-card.tsx';
export { SeenFromCard } from './ui/seen-from-card.tsx';
export { SlopeSwitch } from './ui/slope-switch.tsx';
export { TerrainToolbar, type TerrainToolsProps } from './ui/terrain-toolbar.tsx';
export { useChangedAnswers, type ChangedWords } from './ui/use-changed-answers.ts';
export { useHeights, type Heights } from './ui/use-heights.ts';
export { useTerrainMenu } from './ui/use-terrain-menu.ts';
export { ViewCard } from './ui/view-card.tsx';
