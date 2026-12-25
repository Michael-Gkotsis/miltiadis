import type { SavedStep, SavedVideo } from '@miltiadis/domain';
import { useTranslation } from 'react-i18next';
import type { Studio } from '../model/studio.ts';
import { useThings } from './use-studio.ts';

type Way = SavedStep['way'];

/** Seconds as they are read and typed: 2.6. */
export const secondsOf = (ms: number): string => (Math.round(ms / 100) / 10).toFixed(1);

/** Minutes and seconds: 0:06.4. */
export function clockOf(ms: number, hasTenths = true): string {
  const tenths = Math.floor(ms / 100);
  const [minutes, seconds] = [Math.floor(tenths / 600), Math.floor((tenths % 600) / 10)];
  const clock = `${String(minutes)}:${String(seconds).padStart(2, '0')}`;
  return hasTenths ? `${clock}.${String(tenths % 10)}` : clock;
}

/** The length of a video, with tenths only where it has any. */
export const lengthText = (ms: number): string => clockOf(ms, ms % 1000 !== 0);

/** What the things, the parts and the steps of a video are called. */
export function useNames(studio: Studio) {
  const { t } = useTranslation('studio');
  const things = useThings(studio);
  const coming: Readonly<Record<Way, string>> = {
    fade: t('ways.fade'),
    along: t('ways.along'),
    grow: t('ways.grow'),
    letters: t('ways.letters'),
  };
  const going: Readonly<Record<Way, string>> = {
    fade: t('ways.fadeOut'),
    along: t('ways.alongOut'),
    grow: t('ways.growOut'),
    letters: t('ways.letters'),
  };
  const wayName = (kind: SavedStep['kind'], way: Way): string =>
    (kind === 'leaves' ? going : coming)[way];
  const partName = ({ thing }: Pick<SavedStep, 'thing'>): string => {
    if (thing.of !== 'drawing') return '';
    const parts = {
      all: '',
      line: t('parts.line'),
      fill: t('parts.fill'),
      label: t('parts.text'),
      ring: t('parts.ring', { number: String((thing.ring ?? 0) + 1) }),
    };
    return parts[thing.part];
  };
  const thingName = (
    { thing }: Pick<SavedStep, 'thing'>,
    { words }: Pick<SavedVideo, 'words'>,
  ): string => {
    switch (thing.of) {
      case 'view':
        return t('list.viewName');
      case 'layer':
        return studio.layers().find(({ layer }) => layer === thing.layer)?.name ?? thing.layer;
      case 'words':
        return words.find(({ id }) => id === thing.id)?.text ?? t('list.gone');
      case 'drawing':
      case 'kept':
        return (
          things.find(({ of, id }) => of === thing.of && id === thing.id)?.name ?? t('list.gone')
        );
    }
  };
  const nameOfId = (id: number): string =>
    things.find((each) => each.of === 'drawing' && each.id === id)?.name ?? t('list.gone');
  const viewWord = (step: SavedStep, from: number): string => {
    if (step.follows !== null) return t('time.followed', { name: nameOfId(step.follows) });
    const to = step.view?.zoomMilli ?? from;
    if (Math.abs(to - from) < 100) return t('time.moves');
    return to > from ? t('time.zoomIn') : t('time.zoomOut');
  };
  /** What a step does, in a word or two; `zoomBefore` is that of the view before a step of the view. */
  const stepWord = (step: SavedStep, zoomBefore = 0): string => {
    if (step.thing.of === 'view') return viewWord(step, zoomBefore);
    if (step.kind === 'changes') return t('kinds.changes');
    return step.lengthMs === 0 ? t('ways.once') : wayName(step.kind, step.way);
  };
  return { wayName, partName, thingName, stepWord };
}
