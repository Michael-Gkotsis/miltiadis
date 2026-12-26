/**
 * The terrain tools: sight line, height profile, what can be seen from a place, and slopes (M2 plan 8).
 *
 * @remarks
 * Owns: the public API of the `terrain-tools` slice: the buttons, the places for the keyboard, the cards,
 * the switch of the slopes, the rows of what is kept, its part in the project, and the tools of a map, which
 * the menu of a place works too.
 * Does not own: where they stand (`widgets/`), the kind of ground (`entities/ground`), what heights count
 * from (`entities/height-origin`), the map (`shared/map-adapter`) or working anything out
 * (`shared/worker-client`).
 * Runs in: Electron renderer.
 */
export { analysisOnMap, type AnalysisOnMap } from './model/analysis-words.ts';
export type { KeptThing } from './model/things-on-map.ts';
export {
  followTools,
  profileBesideAt,
  thingsKept,
  toolsAt,
  type ToolsInVideo,
} from './model/follow-tools.ts';
export { turnedOf } from './model/turned.ts';
export { drawnLinesOf, risesOf } from './model/drawn-lines.ts';
export { createAnswerChanges, type AnswerChanges } from './model/changed-answers.ts';
export { keepInProject } from './model/keep-in-project.ts';
export { isBareAt } from './lib/under.ts';
export { areasOf } from './model/areas.ts';
export { keepQuestions } from './model/keep-questions.ts';
export { KEPT_PART } from './model/kept-part.ts';
export { terrainToolsOf, type TerrainTools } from './model/terrain-tools.ts';
export { slopeLayerOf } from './model/slope-layer.ts';
export { SLOPES_THING } from './model/things-on-map.ts';
export { DrawnFigures } from './ui/drawn-figures.tsx';
export { createKeptArranging, type KeptArranging } from './model/arrange-kept.ts';
export { useKeptRows, type KeptRows } from './ui/use-kept-rows.tsx';
export { OverviewCard } from './ui/overview-card.tsx';
export { PathCard } from './ui/path-card.tsx';
export { PlaceHandles } from './ui/place-handles.tsx';
export { SectionCard } from './ui/section-card.tsx';
export { SeenFromCard } from './ui/seen-from-card.tsx';
export { SlopeSwitch } from './ui/slope-switch.tsx';
export { TerrainInput, TerrainTiles, useTerrainFace } from './ui/terrain-tiles.tsx';
export type { TerrainTool } from './model/tool-points.ts';
export type { TerrainToolsProps } from './ui/tool-props.ts';
export { useChangedAnswers, type ChangedWords } from './ui/use-changed-answers.ts';
export { useTerrainMenu } from './ui/use-terrain-menu.ts';
export type { WayOn } from './ui/edge-notice.tsx';
export { ViewCard } from './ui/view-card.tsx';
