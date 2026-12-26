/**
 * Domain core shared by every runtime.
 *
 * @remarks
 * Owns: brands, `Result`, errors and what a log may say of one, byte helpers, the `Hasher` port, the
 * exact-`Math` module, the `DeflatePort`, `Settings` and `PackCatalogue` ports, the schemas of the persisted
 * files, the parsers of the terrain pack, overview pack and terrain patch manifests, the project file and canonical JSON, the
 * classes of slope, and geodesy on WGS 84 (`geo/`): projection, references, geodesics, bearings, the magnetic
 * declination, the frame of a terrain pack and its analysis grid, the coordinate reference systems ED50 and
 * Greek Grid TM87 beside WGS 84, the reading of typed coordinates, and the grid lines of the map.
 * Does not own: anything that touches a database, the DOM or Node; formatting for people; test helpers
 * (sub-path `@miltiadis/domain/testing`); files of other map programs (sub-path `@miltiadis/domain/exchange`);
 * the bytes of PMTiles archives (sub-path `@miltiadis/domain/pmtiles`); putting tiles of several packs together
 * (sub-path `@miltiadis/domain/tiles`); the layout of the kernel memory (sub-path `@miltiadis/domain/layout`);
 * the placing of map sheets (sub-path `@miltiadis/domain/georef`).
 * Runs in: every runtime (Web Worker, Node, utility process, renderer, main).
 *
 * INVARIANT: this package imports no other workspace package; Zod is its only run-time dependency.
 *
 * @see docs/plans/M00-foundations.md sections 2.2 and 7.1
 *
 * @packageDocumentation
 */

export type { Brand } from './core/brand.ts';
export type { Result } from './core/result.ts';
export { err, ok } from './core/result.ts';
export type { DataErrorWhere, ErrorData, ErrorDetails } from './core/errors.ts';
export { AbortError, DataError, InvariantError, UserError } from './core/errors.ts';
export { assertNever } from './core/assert-never.ts';
export type { ErrorFacts } from './core/error-facts.ts';
export { errorFacts } from './core/error-facts.ts';
export { assertLittleEndian } from './bytes/endian.ts';
export { fromHex, toHex } from './bytes/hex.ts';
export type { CompressFn, Hasher, HasherFactory } from './hash/hasher.ts';
export { compressTs, createSha256, sha256, sha256TsFactory } from './hash/sha256.ts';
export {
  abs,
  ceil,
  clz32,
  floor,
  fround,
  imul,
  max,
  min,
  round,
  sign,
  sqrt,
  trunc,
} from './det-math/exact.ts';
export type { DeflatePort } from './ports/deflate.ts';
export type { Settings, SettingsError } from './ports/settings.ts';
export type {
  CatalogueError,
  ExtentE7,
  ItemId,
  PackCatalogue,
  PackCursor,
  PackDetail,
  PackDetailLayer,
  PackSort,
  PackStatus,
  PackSummary,
} from './ports/pack-catalogue.ts';
export { catalogueSources } from './ports/pack-catalogue.ts';
export {
  MOST_SHEETS,
  PRINT_PAPERS,
  PRINT_SCALES,
  PRINT_TURNS,
  PrintSettings,
} from './schemas/print.ts';
export {
  LAYER_GROUP_IDS,
  LAYER_SECTION_IDS,
  SettingDefaults,
  SettingSchemas,
  SIDE_PANEL_IDS,
} from './schemas/settings.ts';
export type {
  LayerGroupId,
  LayerSectionId,
  SettingKey,
  SettingValue,
  SidePanelId,
} from './schemas/settings.ts';
export { EpochMs, Sha256Hex } from './schemas/primitives.ts';
export {
  heldWhole,
  placeOfSaved,
  savedPlace,
  savedText,
  savedTurn,
} from './formats/saved-numbers.ts';
export { GpuProbe, HardwareProfile } from './schemas/hardware-profile.ts';
export { BenchResult, BudgetFile, PerfBudget } from './schemas/bench.ts';
export { BuildManifest } from './schemas/build-manifest.ts';
export { DiagnosticData, DiagnosticEvent, DiagnosticRecord } from './schemas/diagnostics.ts';
export type { LogDiagnostic } from './schemas/diagnostics.ts';
export { SpikeReport } from './schemas/spike-report.ts';
export { PackLayerV1, PackManifestV1 } from './schemas/pack-manifest.ts';
export type { PackManifestAsV1 } from './schemas/pack-manifest.ts';
export {
  GRID_MAX_CELLS,
  GridFrameV1,
  GridLayerV2,
  PackLayerV2,
  PackManifestV2,
  TerrainSourceV2,
} from './schemas/pack-manifest-v2.ts';
export {
  GRID_CELL_LADDER_MM,
  PACK_ATTRIBUTION_MAX,
  PACK_ORIGINALS_MAX,
  PACK_SHAPES,
  PACK_ZOOM_MAX,
} from './schemas/pack-manifest-v3.ts';
export {
  DRAWING_LAYERS_MAX,
  PackLayerV4,
  PackManifestV4,
  TerrainSourceV4,
} from './schemas/pack-manifest-v4.ts';
export type { GridLayer, PackLayer, PackManifest } from './schemas/pack-manifest-v4.ts';
export { OVERVIEW_ZOOM_MAX, OverviewManifestV1 } from './schemas/overview-manifest.ts';
export type { OverviewManifest } from './schemas/overview-manifest.ts';
export { SLOPE_BAND_EDGES_V1 } from './terrain-analysis/slope-bands.ts';
export type {
  BegunStep,
  StepPace,
  StepTime,
  TimelineState,
  TimelineStep,
} from './studio/timeline.ts';
export {
  frameCountOf,
  frameTimeMs,
  stepShareAt,
  timelineStateAt,
  WHOLE_SHARE,
} from './studio/timeline.ts';
export { TerrainPatchV1 } from './schemas/terrain-patch.ts';
export type { TerrainPatch } from './schemas/terrain-patch.ts';
export { parseTerrainPatch, TERRAIN_PATCH_MAX_BYTES } from './formats/terrain-patch.ts';
export {
  MapSheetV1,
  MOST_SHEET_POINTS,
  MOST_SHEETS_SHOWN,
  ProjectSheetsV1,
  SHEET_FORMATS,
  SHEET_GRIDS,
  SHEET_MAX_PX,
  SHEET_PAPERS,
} from './schemas/map-sheet.ts';
export type {
  MapSheet,
  PlacedSheet,
  ProjectSheets,
  SavedSheetPoint,
  ShownSheet,
} from './schemas/map-sheet.ts';
export { MAP_SHEET_MAX_BYTES, parseMapSheet } from './formats/map-sheet.ts';
export {
  MapViewV1,
  PROJECT_ENTRY_MAX_BYTES,
  ProjectManifestV1,
  ProjectMapV1,
  ProjectStateV1,
} from './schemas/project.ts';
export type {
  ProjectEntryFacts,
  ProjectManifest,
  ProjectMap,
  ProjectState,
  SavedMapView,
} from './schemas/project.ts';
export { ProjectGroupsV1 } from './schemas/project-groups.ts';
export type { ProjectGroups } from './schemas/project-groups.ts';
export { ProjectTerrainV2 } from './schemas/kept-terrain.ts';
export type { ProjectTerrain, SavedKept } from './schemas/kept-terrain.ts';
export { DRAWN_LENGTH_MAX_MM, ProjectDrawingsV2 } from './schemas/drawings.ts';
export type { ProjectDrawings, SavedDrawing, SavedDrawingType } from './schemas/drawings.ts';
export { ProjectStudioV2, studioVersionOf, VIDEO_MAX_MS } from './schemas/studio.ts';
export type { ProjectStudio, SavedStep, SavedVideo } from './schemas/studio.ts';
export type { Project, ProjectEntry, ProjectHead } from './formats/project.ts';
export {
  parseProjectDrawings,
  parseProjectGroups,
  parseProjectManifest,
  parseProjectMap,
  parseProjectPrint,
  parseProjectSheets,
  parseProjectState,
  parseProjectStudio,
  parseProjectTerrain,
  savedDrawingOf,
  PROJECT_MANIFEST_MAX_BYTES,
  projectDrawingsEntry,
  projectEntryFacts,
  projectGroupsEntry,
  projectMapEntry,
  projectPrintEntry,
  projectSheetsEntry,
  projectStudioEntry,
  projectTerrainEntry,
  readProject,
  withNamedGroups,
  writeProject,
  writeProjectManifest,
} from './formats/project.ts';
export { canonicalJson } from './formats/canonical-json.ts';
export { parseOverviewManifest } from './formats/overview-manifest.ts';
export { PACK_MANIFEST_MAX_BYTES, parsePackManifest } from './formats/pack-manifest.ts';
export type { PackFieldV4 } from './formats/written-manifest.ts';
export { packFieldsV4, storedPackManifest } from './formats/written-manifest.ts';
export type { Ellipsoid } from './geo/ellipsoid.ts';
export type { TmGrid } from './geo/transverse-mercator.ts';
export {
  GeoStatus,
  GREEK_GRID,
  tmForward,
  tmInverse,
  UTM_ED50,
  UTM_WGS84,
} from './geo/transverse-mercator.ts';
export type { Geodetic, GeoError } from './geo/geodetic.ts';
export type { UtmPoint, UtmZone } from './geo/utm.ts';
export { geodeticFromUtm, utmFromGeodetic, utmZone, utmZoneOf } from './geo/utm.ts';
export type { MgrsCell, MgrsParseError, MgrsRef } from './geo/mgrs.ts';
export { mgrsFromGeodetic, mgrsToText, parseMgrs } from './geo/mgrs.ts';
export type {
  Declination,
  GridBearing,
  GridConvergence,
  GridLeg,
  MagneticBearing,
  TrueBearing,
} from './geo/bearing.ts';
export {
  bearingToMils,
  bearingToWholeDegrees,
  declinationFromDegrees,
  gridBearing,
  gridConvergenceAt,
  gridFromTrue,
  magneticFromTrue,
  referenceGridLeg,
  trueBearingFromDegrees,
  trueFromGrid,
  trueFromMagnetic,
} from './geo/bearing.ts';
export type { GeodesicLine } from './geo/geodesic.ts';
export { geodesicDirect, geodesicInverse } from './geo/geodesic.ts';
export type { PolygonMeasures } from './geo/area.ts';
export { polygonArea } from './geo/area.ts';
export type { WmmAnswer } from './geo/magnetic/wmm.ts';
export { wmmDeclination } from './geo/magnetic/wmm.ts';
export type { PackFrame } from './geo/pack-frame.ts';
export {
  frameExtentE7,
  frameGrid,
  geodeticFromGridMm,
  gridMmFromGeodetic,
  packFrameOf,
} from './geo/pack-frame.ts';
export type { GridFrame } from './geo/grid-frame.ts';
export {
  cellsAtLevel,
  frameHashOf,
  GRID_TILE_CELLS,
  gridFrameOf,
  levelCountOf,
  tileCountOf,
  tilesAtLevel,
  zoneWord,
} from './geo/grid-frame.ts';
export type {
  GridView,
  MgrsGridBuffers,
  MgrsGridCounts,
  MgrsGridLabel,
  MgrsLineLabel,
  MgrsSquareLabel,
} from './geo/mgrs-grid.ts';
export { gridSpacingM, mgrsGridLines, referenceGridLines } from './geo/mgrs-grid.ts';
export type { DatumId } from './geo/datum.ts';
export { datumFromWgs84, wgs84FromDatum } from './geo/datum.ts';
export type { ReferenceSystem, ReferenceSystemId, SheetGrid, SheetGridId } from './geo/crs.ts';
export {
  geodeticFromGrid,
  gridFromGeodetic,
  REFERENCE_SYSTEMS,
  referenceText,
  sheetGrid,
} from './geo/crs.ts';
export type { CoordError, CoordinateText } from './geo/coordinate-text.ts';
export { parseCoordinateText, parseReferenceText } from './geo/coordinate-text.ts';
export type {
  GridRectMm,
  LineFigure,
  PaperId,
  PaperRect,
  PaperTurn,
  PrintScale,
  Sheet,
  SheetFormat,
  SheetLine,
  SheetPlan,
} from './print/sheet-layout.ts';
export {
  figureOf,
  plannedGroundMm,
  printGridSpacingM,
  scaleForOneSheet,
  sheetFormat,
  sheetGridLines,
  sheetsFor,
  sheetsOf,
  SHARED_UM,
} from './print/sheet-layout.ts';
export { outputMarking } from './core/marking.ts';
