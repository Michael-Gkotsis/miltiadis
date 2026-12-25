import errors from './locales/el/errors.json';
import layersPanel from './locales/el/layers-panel.json';
import addHeights from './locales/el/add-heights.json';
import newPack from './locales/el/new-pack.json';
import openPack from './locales/el/open-pack.json';
import terrainPack from './locales/el/terrain-pack.json';
import toggleLayers from './locales/el/toggle-layers.json';

/**
 * The Greek messages there are so far, by namespace: those of opening and making a terrain pack, the
 * layers panel and the error texts. Another namespace shows the English texts. Loaded only when the language is Greek.
 */
export const EL = {
  errors,
  'add-heights': addHeights,
  'new-pack': newPack,
  'open-pack': openPack,
  'terrain-pack': terrainPack,
  'layers-panel': layersPanel,
  'toggle-layers': toggleLayers,
} as const;
