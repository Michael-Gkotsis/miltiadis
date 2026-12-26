import manageProjects from './locales/en/manage-projects.json';
import exchange from './locales/en/exchange.json';
import drawing from './locales/en/drawing.json';
import ground from './locales/en/ground.json';
import heightOrigin from './locales/en/height-origin.json';
import joinPacks from './locales/en/join-packs.json';
import mapCanvas from './locales/en/map-canvas.json';
import measure from './locales/en/measure.json';
import guide from './locales/en/guide.json';
import addHeights from './locales/en/add-heights.json';
import mapSheets from './locales/en/map-sheets.json';
import namedViews from './locales/en/named-views.json';
import newPack from './locales/en/new-pack.json';
import openPack from './locales/en/open-pack.json';
import printMap from './locales/en/print-map.json';
import regionPacks from './locales/en/region-packs.json';
import sidePanel from './locales/en/side-panel.json';
import statusBar from './locales/en/status-bar.json';
import studio from './locales/en/studio.json';
import terrainPack from './locales/en/terrain-pack.json';
import terrainTools from './locales/en/terrain-tools.json';
import toggleLayers from './locales/en/toggle-layers.json';
import topBar from './locales/en/top-bar.json';
import type { i18n as I18n } from 'i18next';

/** The English messages that only the parts round the map show. */
export const EN_WORKSPACE = {
  guide,
  'manage-projects': manageProjects,
  drawing,
  exchange,
  ground,
  'height-origin': heightOrigin,
  'join-packs': joinPacks,
  'map-canvas': mapCanvas,
  'map-sheets': mapSheets,
  measure,
  'add-heights': addHeights,
  'named-views': namedViews,
  'new-pack': newPack,
  'open-pack': openPack,
  'print-map': printMap,
  'region-packs': regionPacks,
  'side-panel': sidePanel,
  'status-bar': statusBar,
  studio,
  'terrain-pack': terrainPack,
  'terrain-tools': terrainTools,
  'toggle-layers': toggleLayers,
  'top-bar': topBar,
} as const;

/** Puts them in `i18n`, unless they are there. */
export function addWorkspaceMessages(i18n: I18n): void {
  for (const [namespace, messages] of Object.entries(EN_WORKSPACE)) {
    if (!i18n.hasResourceBundle('en', namespace)) {
      i18n.addResourceBundle('en', namespace, messages);
    }
  }
}
