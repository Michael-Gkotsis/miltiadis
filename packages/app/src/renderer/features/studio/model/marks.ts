/**
 * What stands on every video beside its own words: its name, the marking of the project, the scale with
 * north, and whose data the map shows (M2 plan 1.11, T106).
 *
 * @remarks
 * Owns: `marksOfVideos`, in the language of the application.
 * Does not own: how they are drawn (`../lib/frame-marks.ts`) or whose data it is (the caller says).
 * Runs in: Electron renderer, without the DOM.
 */
import { outputMarking, type SavedVideo } from '@miltiadis/domain';
import type { i18n as I18n } from 'i18next';
import { TITLE, type ProjectDocument } from '@/entities/map-project/index.ts';
import { formatMeasure } from '@/shared/lib/index.ts';
import type { VideoMarks } from './frames.ts';

export const marksOfVideos =
  (
    { get }: Pick<ProjectDocument, 'get'>,
    i18n: I18n,
    creditsNow: () => readonly string[],
  ): ((video: SavedVideo) => VideoMarks) =>
  ({ name, hasTitle, hasScale }) => {
    const t = i18n.getFixedT(null, 'studio');
    const lengthText = (metres: number): string =>
      metres < 1000
        ? t('metres', { value: formatMeasure(i18n.language, metres) })
        : t('kilometres', { value: formatMeasure(i18n.language, metres / 1000) });
    return {
      title: hasTitle && name !== '' ? name : null,
      marking: outputMarking(get(TITLE).marking),
      credits: creditsNow(),
      scale: hasScale ? { lengthText, north: t('north') } : null,
    };
  };
