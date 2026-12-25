/**
 * The tool rail of the map and what the chosen tool needs on screen (M1 plan 8).
 *
 * @remarks
 * Owns: the tools as buttons, and putting together the input of the map, the
 * readout chip, the field of a label, the leg by numbers and the next rings.
 * Does not own: what the tools do (`../model`) or where the rail stands (`widgets/map-canvas`).
 * Runs in: Electron renderer.
 */
import { useState, useSyncExternalStore, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { mapSettingsOf } from '@/shared/config/index.ts';
import type { Api } from '@/shared/api/index.ts';
import { useGuideOffers } from '@/shared/guide-door/index.ts';
import type { MapAdapter } from '@/shared/map-adapter/index.ts';
import { IconButton, Toolbar } from '@/shared/ui/index.ts';
import { measureSessionOf } from '../model/measure-session.ts';
import type { MEASURE_KINDS } from '../model/kinds.ts';
import { DrawButton, DrawPalette } from './draw-palette.tsx';
import { GLYPHS, PENCIL } from './tool-glyphs.tsx';
import { LabelBox } from './label-box.tsx';
import { NumbersCard } from './numbers-card.tsx';
import { ReadoutChip } from './readout-chip.tsx';
import { RingsCard } from './rings-card.tsx';
import { TypeDialog } from './type-dialog.tsx';
import { useInput } from './use-input.ts';
import { useWording } from './use-wording.ts';
import styles from './measure-tools.module.css';

/** The measuring tools; the drawing tools have a card of their own (`draw-palette.tsx`). */
type RailTool = 'select' | (typeof MEASURE_KINDS)[number];

const TOOLS: readonly RailTool[] = ['select', 'distance', 'bearing', 'area', 'rings', 'text'];

const glyph = (lines: ReactNode) => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    {lines}
  </svg>
);

/** The tools that a chapter of the guide starts: those of the rail, and two of the card. */
const IN_GUIDE = [...TOOLS, 'freehand', 'marker'] as const;

export interface MeasureToolsProps {
  readonly map: MapAdapter;
  readonly api: Pick<Api, 'settings'>;
}

export function MeasureTools({ map, api }: MeasureToolsProps) {
  const { t } = useTranslation('measure');
  const [session] = useState(() => measureSessionOf(map, api.settings));
  const [settings] = useState(() => mapSettingsOf(api.settings));
  const tool = useSyncExternalStore(
    session.store.subscribe,
    () => session.store.getState().draft.tool,
  );
  const isSuspended = useSyncExternalStore(
    session.store.subscribe,
    () => session.store.getState().isSuspended,
  );
  const words = useWording(settings);
  useInput(map, session);
  const [offers] = useState(() => ({
    ...Object.fromEntries(
      IN_GUIDE.map((each) => [
        each,
        {
          icon: glyph(GLYPHS[each]),
          run: () => {
            session.send({ type: 'choose', tool: each }, false);
            map.focus();
          },
        },
      ]),
    ),
    draw: {
      icon: glyph(PENCIL),
      run: () => {
        session.store.setState({ isPaletteOpen: true });
      },
    },
  }));
  useGuideOffers(offers);
  // A key is written out where it is used.
  const names: Readonly<Record<RailTool, string>> = {
    select: t('tools.select'),
    distance: t('tools.distance'),
    bearing: t('tools.bearing'),
    area: t('tools.area'),
    rings: t('tools.rings'),
    text: t('tools.text'),
  };
  const shortcuts: Readonly<Record<RailTool, string>> = {
    select: t('keys.select'),
    distance: t('keys.distance'),
    bearing: t('keys.bearing'),
    area: t('keys.area'),
    rings: t('keys.rings'),
    text: t('keys.text'),
  };
  const hints: Readonly<Record<RailTool, string>> = {
    select: t('hints.select'),
    distance: t('hints.distance'),
    bearing: t('hints.bearing'),
    area: t('hints.area'),
    rings: t('hints.rings'),
    text: t('hints.text'),
  };
  return (
    <div className={styles['tools']}>
      <div className={styles['rails']}>
        <Toolbar label={t('tools.label')} orientation="vertical">
          {TOOLS.map((each) => (
            <IconButton
              key={each}
              label={names[each]}
              shortcut={shortcuts[each]}
              hint={hints[each]}
              icon={glyph(GLYPHS[each])}
              isSelected={tool === each && !isSuspended}
              onPress={() => {
                // A second press of a tool puts it down.
                session.send({ type: 'choose', tool: tool === each ? 'select' : each }, false);
                map.focus();
              }}
            />
          ))}
        </Toolbar>
        <DrawButton session={session} />
      </div>
      <DrawPalette map={map} session={session} />
      <NumbersCard session={session} words={words} />
      {tool === 'rings' && <RingsCard session={session} words={words} />}
      <ReadoutChip map={map} session={session} settings={settings} words={words} />
      <LabelBox map={map} session={session} />
      <TypeDialog session={session} />
    </div>
  );
}
