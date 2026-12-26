/**
 * The terrain pack builder: a map pack from elevation, map features and pictures, and the overview of a region.
 *
 * @remarks
 * Owns: the entry point of the package.
 * Does not own: the format of a pack (`@miltiadis/domain`), the grid files (`@miltiadis/terrain`) or the
 * command line (`packages/tools/src/pack/`).
 * Runs in: Node 24 and 26, and an Electron utility process; never in main or the renderer.
 *
 * @packageDocumentation
 */
export { hasRoom, isDiskFull } from './disk-room.ts';
export { parsePackBuildConfig, type PackBuildConfig } from './config.ts';
export { datacard } from './datacard.ts';
export { createProcessRunner, type ProcessRunnerOptions } from './gdal/process-runner.ts';
export type { GdalOutput, GdalProgram, GdalRunner } from './gdal/runner.ts';
export { estimatePack, type PackCost, type PackEstimate } from './from-files/estimate.ts';
export type { FeatureKind, ShapeAnswer } from './from-files/feature-rules.ts';
export type { DrawingFile } from './from-files/drawing.ts';
export { ELLIPSOID } from './from-files/file-facts.ts';
export {
  inspectFile,
  partsOf,
  type Box,
  type FeaturesFile,
  type HeightsFile,
  type InspectedFile,
  type PictureFile,
  type UnusableFile,
} from './from-files/inspect.ts';
export {
  gatherFiles,
  makePack,
  packDatum,
  sourceTextOf,
  type GatheredFiles,
  type HeightsRole,
  type PackFile,
  type PackWishes,
  type SourceText,
} from './from-files/make-pack.ts';
export { makeAreaOverview } from './from-files/area-overview.ts';
export { COVER_CLASSES } from './from-files/land-cover.ts';
export { inspectKept, type KeptInPack } from './from-files/from-pack.ts';
export {
  listPlannerFiles,
  MAX_FILES,
  newFiles,
  type FileAnswer,
  type PlannerFile,
} from './from-files/planner-files.ts';
export { planArea, type AreaCut, type AreaPlan } from './from-files/plan-area.ts';
export { previewHeights, type Preview } from './from-files/preview.ts';
export { GridFile } from './grid/grid-file.ts';
export { builtGridKernels, dumpGrid } from './grid/read-layer.ts';
export { writeGridLayer, type GridLayerFile, type NativeTile } from './grid/write-layer.ts';
export {
  joinPacks,
  type JoinedPack,
  type JoinedPatch,
  type JoinWishes,
} from './join/join-packs.ts';
export { estimateJoin, pictureOfPacks, type JoinEstimate } from './join/look.ts';
export {
  makeOverview,
  type OverviewSource,
  type OverviewWishes,
} from './overview/make-overview.ts';
export type { PackQuality } from './quality.ts';
export { sha256NodeFactory } from './hash/sha256-node.ts';
export { forLargeAreas } from './large-areas.ts';
export { buildGrid, buildPack, type BuildContext, type PackBuild } from './pipeline.ts';
export { makePatch, patchLevel, type PatchWishes } from './patch/make-patch.ts';
export { NodeFileSource } from './pmtiles/node-file-source.ts';
export { buildSheet, type BuiltSheet, type SheetWishes } from './sheet/build-sheet.ts';
export { gatherSheet, type GatheredSheet, type NearPack } from './sheet/gather-sheet.ts';
export {
  readSheet,
  VIEW_TILE_PX,
  viewZooms,
  writeSheetView,
  type OwnPlace,
  type SheetPicture,
} from './sheet/read-sheet.ts';
export {
  recogniseSheet,
  SHEET_HEAD_BYTES,
  type NoSheet,
  type SheetFormat,
  type TileArchiveFormat,
} from './sheet/recognise.ts';
export { findSheetFolder, type SheetFolder } from './sheet/sheet-folder.ts';
export type { SheetPart, TiePoint } from './sheet/sheet-files.ts';
export { stableJson } from './stable-json.ts';
export { frame, type PackFraming } from './steps/frame.ts';
export type { PackError } from './steps/validate.ts';
export { readManifestOf, verifyPack, type Verification } from './verify.ts';
