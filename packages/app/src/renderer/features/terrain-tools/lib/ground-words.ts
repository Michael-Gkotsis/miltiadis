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

type Words = TFunction<'terrain-tools'>;

/** One word or two, such as "Built-up". */
export function kindWord(t: Words, value: GroundKind): string {
  switch (value) {
    case 'building':
      return t('ground.kinds.building');
    case 'sea':
      return t('ground.kinds.sea');
    case 'lake':
      return t('ground.kinds.lake');
    case 'river':
      return t('ground.kinds.river');
    case 'water':
      return t('ground.kinds.water');
    case 'built':
      return t('ground.kinds.built');
    case 'wood':
      return t('ground.kinds.wood');
    case 'scrub':
      return t('ground.kinds.scrub');
    case 'field':
      return t('ground.kinds.field');
    case 'open':
      return t('ground.kinds.open');
    case 'grass':
      return t('ground.kinds.grass');
    case 'rock':
      return t('ground.kinds.rock');
    case 'sand':
      return t('ground.kinds.sand');
    case 'bare':
      return t('ground.kinds.bare');
    case 'wetland':
      return t('ground.kinds.wetland');
    case 'mangrove':
      return t('ground.kinds.mangrove');
    case 'moss':
      return t('ground.kinds.moss');
    case 'snow':
      return t('ground.kinds.snow');
  }
}

/** In lower case: it follows the kind of ground. */
export function shapeWord(t: Words, value: LandShape): string {
  switch (value) {
    case 'flat':
      return t('ground.shapes.flat');
    case 'hilly':
      return t('ground.shapes.hilly');
    case 'mountains':
      return t('ground.shapes.mountains');
  }
}

/** The short name of an eighth of the compass, 0 for north and 2 for east. */
export function windWord(t: Words, eighth: number): string {
  switch (eighth) {
    case 1:
      return t('ground.winds.ne');
    case 2:
      return t('ground.winds.e');
    case 3:
      return t('ground.winds.se');
    case 4:
      return t('ground.winds.s');
    case 5:
      return t('ground.winds.sw');
    case 6:
      return t('ground.winds.w');
    case 7:
      return t('ground.winds.nw');
    default:
      return t('ground.winds.n');
  }
}
