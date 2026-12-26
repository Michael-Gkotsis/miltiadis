/**
 * What the chosen tool of measuring and drawing needs on screen (M1 plan 8).
 *
 * @remarks
 * Owns: putting together the input of the map, the commands, the readout chip, the field of a label, the
 * leg by numbers and the next rings.
 * Does not own: what the tools do (`../model`), the buttons that choose them (`measure-tiles.tsx`,
 * `draw-tiles.tsx`) or where the cards stand (`widgets/map-canvas`).
 * Runs in: Electron renderer.
 */
import { useState, useSyncExternalStore } from 'react';
import { mapSettingsOf } from '@/shared/config/index.ts';
import type { Api } from '@/shared/api/index.ts';
import { useGuideOffers } from '@/shared/guide-door/index.ts';
import { showCard } from '@/shared/lib/index.ts';
import type { MapAdapter } from '@/shared/map-adapter/index.ts';
import { measureSessionOf } from '../model/measure-session.ts';
import { MEASURING } from './measure-tiles.tsx';
import { glyphOf, PENCIL } from './tool-glyphs.tsx';
import { LabelBox } from './label-box.tsx';
import { NumbersCard } from './numbers-card.tsx';
import { ReadoutChip } from './readout-chip.tsx';
import { RingsCard } from './rings-card.tsx';
import { TypeDialog } from './type-dialog.tsx';
import { useDrawingCommands } from './use-drawing-commands.ts';
import { useInput } from './use-input.ts';
import { useWording } from './use-wording.ts';
import styles from './measure-tools.module.css';

/** The tools that a chapter of the guide starts: the measuring ones, and two for drawing. */
const IN_GUIDE = [...MEASURING, 'freehand', 'marker'] as const;

export interface MeasureToolsProps {
  readonly map: MapAdapter;
  readonly api: Pick<Api, 'settings'>;
}

/** What the tool in hand needs over the map; the tools themselves are chosen in the bar at the top. */
export function MeasureTools({ map, api }: MeasureToolsProps) {
  const [session] = useState(() => measureSessionOf(map, api.settings));
  const [settings] = useState(() => mapSettingsOf(api.settings));
  const tool = useSyncExternalStore(
    session.store.subscribe,
    () => session.store.getState().draft.tool,
  );
  const words = useWording(settings);
  useInput(map, session);
  useDrawingCommands(map, session);
  const [offers] = useState(() => ({
    ...Object.fromEntries(
      IN_GUIDE.map((each) => [
        each,
        {
          icon: glyphOf(each),
          run: () => {
            session.send({ type: 'choose', tool: each }, false);
            map.focus();
          },
        },
      ]),
    ),
    draw: {
      icon: PENCIL,
      run: () => {
        showCard('draw');
      },
    },
  }));
  useGuideOffers(offers);
  return (
    <div className={styles['tools']}>
      <NumbersCard session={session} words={words} />
      {tool === 'rings' && <RingsCard session={session} words={words} />}
      <ReadoutChip map={map} session={session} settings={settings} words={words} />
      <LabelBox map={map} session={session} />
      <TypeDialog session={session} />
    </div>
  );
}
