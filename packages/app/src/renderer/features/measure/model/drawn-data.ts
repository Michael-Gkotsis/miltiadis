/**
 * All drawings of a session as the data of their two overlays, at any scale.
 *
 * @remarks
 * Owns: which drawings are shown, and what the map says beside each.
 * Does not own: the features of a drawing (`../lib/features.ts`) or putting them on a map
 * (`follow-drawings.ts` for the map in the window; the printed map asks for a scale of its own).
 * Runs in: Electron renderer, without the DOM.
 */
import type { i18n as I18n } from 'i18next';
import type { MapSettings } from '@/shared/config/index.ts';
import type { OverlayData } from '@/shared/map-adapter/index.ts';
import { measureFeatures, ringFeatures } from '../lib/features.ts';
import { PALETTE } from '../lib/paints.ts';
import { metresText, riseText, summaryOf, wordingOf, type Wording } from '../lib/readout.ts';
import type { MeasureSession } from './measure-session.ts';
import { riseOf, type MeasureState } from './measure-state.ts';
import type { Measurement } from './measurement.ts';

export const LINES_OVERLAY = 'measure';
export const RINGS_OVERLAY = 'range-rings';

/** A label above the figures; any of them may be empty. */
const linesOf = (...lines: readonly string[]): string =>
  lines.filter((text) => text !== '').join('\n');

/** What the map says beside a drawing: its label, and its figures if it shows them. */
function textOf(words: Wording, { rises }: MeasureState, drawing: Measurement): string {
  if (!drawing.hasFigures) return drawing.label;
  const figures = summaryOf(words, drawing)?.main ?? '';
  return linesOf(drawing.label, figures, riseText(words, riseOf(rises, drawing)));
}

const isDrawn = ({ isHidden }: Measurement): boolean => isHidden !== true;

/** Everything but the range rings; an arrow head is another shape on the ground at another scale. */
export const linesData = (state: MeasureState, words: Wording, metresPerPx: number): OverlayData =>
  measureFeatures(state.committed.filter(isDrawn), (drawing) => textOf(words, state, drawing), {
    metresPerPx,
    palette: PALETTE,
  });

export const ringsData = ({ committed }: MeasureState, words: Wording): OverlayData =>
  ringFeatures(
    committed.filter(isDrawn),
    ({ label, radiusM }) => linesOf(label, metresText(words, radiusM)),
    PALETTE,
  );

/** The data of both overlays by their id, for a map of another scale than the one in the window. */
export function drawnData(
  { store }: Pick<MeasureSession, 'store'>,
  settings: MapSettings,
  i18n: I18n,
  metresPerPx: number,
): Readonly<Record<string, OverlayData>> {
  const words = wordingOf(i18n.getFixedT(null, 'measure'), i18n.language, settings);
  const state = store.getState();
  return {
    [LINES_OVERLAY]: linesData(state, words, metresPerPx),
    [RINGS_OVERLAY]: ringsData(state, words),
  };
}
