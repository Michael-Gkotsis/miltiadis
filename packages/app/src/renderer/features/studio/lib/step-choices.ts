/**
 * What can be chosen for a step, by what it is of.
 *
 * @remarks
 * Owns: the parts of a thing, the ways in which a part comes and goes, and what of it can change.
 * Does not own: the words for them (`../ui/use-names.ts`) or what they do (`entities/moment`, the tools).
 * Runs in: every runtime. No DOM.
 */
import type { SavedStep } from '@miltiadis/domain';
import type { SceneThing } from './new-steps.ts';

type Thing = SavedStep['thing'];
type Way = SavedStep['way'];
export type Field = keyof NonNullable<SavedStep['change']>;

/** The parts of a drawing, each as the thing of a step; one alone where it has no parts. */
export function partsOf({ of, id, sort, rings, hasFill, hasLabel }: SceneThing): readonly Thing[] {
  if (of === 'kept') return [{ of, id }];
  const part = (name: 'all' | 'line' | 'fill' | 'label'): Thing => ({
    of,
    id,
    part: name,
    ring: null,
  });
  const label = hasLabel ? [part('label')] : [];
  switch (sort) {
    case 'place':
      return [part('all')];
    case 'line':
      return [part('all'), part('line'), ...label];
    case 'area':
      return [part('all'), part('line'), ...(hasFill ? [part('fill')] : []), ...label];
    case 'rings':
      return [
        part('all'),
        ...Array.from({ length: rings }, (_, ring): Thing => ({ of, id, part: 'ring', ring })),
      ];
  }
}

/** The ways in which `thing` comes and goes; `sort` is that of its drawing. */
export function waysOf(thing: Thing, sort: SceneThing['sort']): readonly Way[] {
  if (thing.of === 'words') return ['fade', 'letters', 'grow'];
  if (thing.of === 'kept') return sort === 'line' ? ['along', 'fade'] : ['grow', 'fade'];
  if (thing.of !== 'drawing') return ['fade'];
  if (thing.part === 'label') return ['fade', 'letters'];
  if (thing.part === 'fill') return ['fade'];
  if (sort === 'place') return ['fade', 'grow', 'letters'];
  return sort === 'rings' ? ['grow', 'fade', 'along'] : ['along', 'fade', 'grow'];
}

/** What a step can change of `thing`. */
export function fieldsOf(thing: Thing, sort: SceneThing['sort']): readonly Field[] {
  if (thing.of === 'words') return ['text'];
  if (thing.of === 'kept') return [sort === 'area' ? 'targetMm' : 'place', 'strengthPct'];
  if (thing.of !== 'drawing') return [];
  switch (thing.part) {
    case 'label':
      return ['text', 'paint', 'sizePx'];
    case 'fill':
      return ['paint', 'fill', 'strengthPct'];
    case 'ring':
      return ['paint', 'text', 'radiusMm'];
    case 'line':
      return ['paint', 'line', 'widthPx'];
    case 'all':
      if (sort === 'rings') return ['paint', 'place'];
      if (sort === 'place') return ['text', 'paint', 'sizePx', 'place'];
      return [
        'paint',
        'line',
        'widthPx',
        ...(sort === 'area' ? (['fill', 'strengthPct'] as const) : []),
        'text',
      ];
  }
}

/** Whether the thing of a step can change on the way; a layer cannot. */
export const canChange = ({ thing }: Pick<SavedStep, 'thing'>): boolean =>
  thing.of !== 'layer' && thing.of !== 'view';
