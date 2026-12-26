import addHeights from './locales/el/add-heights.json';
import diagnosticsPanel from './locales/el/diagnostics-panel.json';
import drawing from './locales/el/drawing.json';
import errors from './locales/el/errors.json';
import exchange from './locales/el/exchange.json';
import ground from './locales/el/ground.json';
import guide from './locales/el/guide.json';
import heightOrigin from './locales/el/height-origin.json';
import joinPacks from './locales/el/join-packs.json';
import manageProjects from './locales/el/manage-projects.json';
import mapCanvas from './locales/el/map-canvas.json';
import mapSheets from './locales/el/map-sheets.json';
import measure from './locales/el/measure.json';
import namedViews from './locales/el/named-views.json';
import newPack from './locales/el/new-pack.json';
import openPack from './locales/el/open-pack.json';
import perfOverlay from './locales/el/perf-overlay.json';
import printMap from './locales/el/print-map.json';
import regionPacks from './locales/el/region-packs.json';
import shell from './locales/el/shell.json';
import sidePanel from './locales/el/side-panel.json';
import statusBar from './locales/el/status-bar.json';
import studio from './locales/el/studio.json';
import terrainPack from './locales/el/terrain-pack.json';
import terrainTools from './locales/el/terrain-tools.json';
import toggleLayers from './locales/el/toggle-layers.json';
import topBar from './locales/el/top-bar.json';
import type { EN } from './resources.ts';
import type { EN_WORKSPACE } from './resources-workspace.ts';

/** The tree of `T` with any text at its leaves. */
type Translated<T> = { readonly [K in keyof T]: T[K] extends string ? string : Translated<T[K]> };

/**
 * The Greek messages by namespace, loaded only when the language is Greek.
 *
 * @remarks
 * A namespace or a key that is missing here does not compile; the guide's comes in with its chapters. One that English lacks is found by
 * `i18n.test.ts`, which sees more than the type: files are not checked for keys too many.
 */
export const EL = {
  'add-heights': addHeights,
  'diagnostics-panel': diagnosticsPanel,
  drawing,
  errors,
  exchange,
  ground,
  guide,
  'height-origin': heightOrigin,
  'join-packs': joinPacks,
  'manage-projects': manageProjects,
  'map-canvas': mapCanvas,
  'map-sheets': mapSheets,
  measure,
  'named-views': namedViews,
  'new-pack': newPack,
  'open-pack': openPack,
  'perf-overlay': perfOverlay,
  'print-map': printMap,
  'region-packs': regionPacks,
  shell,
  'side-panel': sidePanel,
  'status-bar': statusBar,
  studio,
  'terrain-pack': terrainPack,
  'terrain-tools': terrainTools,
  'toggle-layers': toggleLayers,
  'top-bar': topBar,
} as const satisfies Translated<typeof EN & typeof EN_WORKSPACE>;
