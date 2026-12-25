/**
 * The words for what the ground is (M2 plan, T38).
 *
 * @remarks
 * Owns: which message says each kind of ground, shape of the land and wind.
 * Does not own: the messages (`shared/i18n`) or finding the ground out (`../model/ground.ts`).
 * Runs in: Electron renderer.
 */
import type { TFunction } from 'i18next';
import type { GroundKind, LandShape } from './ground-kinds.ts';

type Words = TFunction<'ground'>;

/** One word or two, such as "Built-up". */
export function kindWord(t: Words, value: GroundKind): string {
  switch (value) {
    case 'building':
      return t('kinds.building');
    case 'sea':
      return t('kinds.sea');
    case 'lake':
      return t('kinds.lake');
    case 'river':
      return t('kinds.river');
    case 'water':
      return t('kinds.water');
    case 'built':
      return t('kinds.built');
    case 'wood':
      return t('kinds.wood');
    case 'scrub':
      return t('kinds.scrub');
    case 'field':
      return t('kinds.field');
    case 'open':
      return t('kinds.open');
    case 'grass':
      return t('kinds.grass');
    case 'rock':
      return t('kinds.rock');
    case 'sand':
      return t('kinds.sand');
    case 'bare':
      return t('kinds.bare');
    case 'wetland':
      return t('kinds.wetland');
    case 'mangrove':
      return t('kinds.mangrove');
    case 'moss':
      return t('kinds.moss');
    case 'snow':
      return t('kinds.snow');
  }
}

/** In lower case: it follows the kind of ground. */
export function shapeWord(t: Words, value: LandShape): string {
  switch (value) {
    case 'flat':
      return t('shapes.flat');
    case 'hilly':
      return t('shapes.hilly');
    case 'mountains':
      return t('shapes.mountains');
  }
}

/** The short name of an eighth of the compass, 0 for north and 2 for east. */
export function windWord(t: Words, eighth: number): string {
  switch (eighth) {
    case 1:
      return t('winds.ne');
    case 2:
      return t('winds.e');
    case 3:
      return t('winds.se');
    case 4:
      return t('winds.s');
    case 5:
      return t('winds.sw');
    case 6:
      return t('winds.w');
    case 7:
      return t('winds.nw');
    default:
      return t('winds.n');
  }
}
