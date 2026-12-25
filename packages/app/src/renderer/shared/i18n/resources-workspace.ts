import drawing from './locales/en/drawing.json';
import ground from './locales/en/ground.json';
import heightOrigin from './locales/en/height-origin.json';
import mapCanvas from './locales/en/map-canvas.json';
import measure from './locales/en/measure.json';
import addHeights from './locales/en/add-heights.json';
import newPack from './locales/en/new-pack.json';
import statusBar from './locales/en/status-bar.json';
import terrainTools from './locales/en/terrain-tools.json';
import type { i18n as I18n } from 'i18next';

/** The English messages that only the parts round the map show. */
export const EN_WORKSPACE = {
  drawing,
  ground,
  'height-origin': heightOrigin,
  'map-canvas': mapCanvas,
  measure,
  'add-heights': addHeights,
  'new-pack': newPack,
  'status-bar': statusBar,
  'terrain-tools': terrainTools,
} as const;

/** Puts them in `i18n`, unless they are there. */
export function addWorkspaceMessages(i18n: I18n): void {
  for (const [namespace, messages] of Object.entries(EN_WORKSPACE)) {
    if (!i18n.hasResourceBundle('en', namespace)) {
      i18n.addResourceBundle('en', namespace, messages);
    }
  }
}
