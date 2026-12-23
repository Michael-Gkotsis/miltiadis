import errors from './locales/el/errors.json';
import openPack from './locales/el/open-pack.json';
import terrainPack from './locales/el/terrain-pack.json';

/**
 * The Greek messages there are so far, by namespace: those of opening a terrain pack and the error
 * texts. Another namespace shows the English texts. Loaded only when the language is Greek.
 */
export const EL = {
  errors,
  'open-pack': openPack,
  'terrain-pack': terrainPack,
} as const;
