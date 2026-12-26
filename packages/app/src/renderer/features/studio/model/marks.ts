/**
 * What stands on every video beside its own words: its name, the marking of the project, the scale with
 * north, and whose data the map shows (M2 plan 1.11, T106).
 *
 * @remarks
 * Owns: `marksOfVideos`, in the language of the application.
 * Does not own: how they are drawn (`../lib/frame-marks.ts`) whose data it is or its marking (the caller says).
 * Runs in: Electron renderer, without the DOM.
 */
import type { SavedVideo } from '@miltiadis/domain';
import type { i18n as I18n } from 'i18next';
import { scaleText } from '../lib/scale-text.ts';
import type { VideoMarks } from './frames.ts';

export const marksOfVideos =
  (
    i18n: I18n,
    creditsNow: () => readonly string[],
    markingNow: () => string | null,
  ): ((video: SavedVideo) => VideoMarks) =>
  ({ name, hasTitle, hasScale }) => {
    const t = i18n.getFixedT(null, 'studio');
    const lengthText = (metres: number): string => scaleText(t, i18n.language, metres);
    return {
      title: hasTitle && name !== '' ? name : null,
      marking: markingNow(),
      credits: creditsNow(),
      scale: hasScale ? { lengthText, north: t('north') } : null,
    };
  };
