import errors from './locales/el/errors.json';
import addHeights from './locales/el/add-heights.json';
import guide from './locales/el/guide.json';
import joinPacks from './locales/el/join-packs.json';
import newPack from './locales/el/new-pack.json';
import openPack from './locales/el/open-pack.json';
import sidePanel from './locales/el/side-panel.json';
import terrainPack from './locales/el/terrain-pack.json';
import toggleLayers from './locales/el/toggle-layers.json';

/**
 * The Greek messages there are so far, by namespace: those of opening and making a terrain pack, the
 * side panel, the guide and the error texts. Another namespace shows the English texts. Loaded only when the language is Greek.
 */
export const EL = {
  errors,
  'add-heights': addHeights,
  guide,
  'join-packs': joinPacks,
  'new-pack': newPack,
  'open-pack': openPack,
  'side-panel': sidePanel,
  'terrain-pack': terrainPack,
  'toggle-layers': toggleLayers,
} as const;
