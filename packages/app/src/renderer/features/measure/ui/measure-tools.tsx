/**
 * The tool rail of the map and what the chosen tool needs on screen (M1 plan 8).
 *
 * @remarks
 * Owns: the tools as buttons, and putting together the input of the map, the overlays, the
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
import type { Tool } from '../model/tool-machine.ts';
import { LabelBox } from './label-box.tsx';
import { NumbersCard } from './numbers-card.tsx';
import { ReadoutChip } from './readout-chip.tsx';
import { RingsCard } from './rings-card.tsx';
import { useInput } from './use-input.ts';
import { useOverlays } from './use-overlays.ts';
import { useWording } from './use-wording.ts';
import styles from './measure-tools.module.css';

/** The glyphs of the mock-up's rail (`s_main.py`). */
const GLYPHS: Readonly<Record<Tool, ReactNode>> = {
  select: <path d="M5 3l14 8-6 1.5L10 19z" />,
  distance: (
    <>
      <path d="M3 17L17 3l4 4L7 21z" />
      <path d="M7 13l2 2M10 10l2 2M13 7l2 2" />
    </>
  ),
  bearing: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 12l5-6" />
      <path d="M12 3v3" />
    </>
  ),
  area: <path d="M4 7l7-4 9 5-3 11-11 1z" />,
  text: <path d="M5 7V4h14v3M12 4v16M9 20h6" />,
  rings: (
    <>
      <circle cx="12" cy="12" r="3" />
      <circle cx="12" cy="12" r="6.5" />
      <circle cx="12" cy="12" r="10" />
    </>
  ),
};

const TOOLS: readonly Tool[] = ['select', 'distance', 'bearing', 'area', 'rings', 'text'];

const glyphOf = (tool: Tool): ReactNode => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    {GLYPHS[tool]}
  </svg>
);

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
  useOverlays(session, words);
  const [offers] = useState(() =>
    Object.fromEntries(
      TOOLS.map((each) => [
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
  );
  useGuideOffers(offers);
  // A key is written out where it is used.
  const names: Readonly<Record<Tool, string>> = {
    select: t('tools.select'),
    distance: t('tools.distance'),
    bearing: t('tools.bearing'),
    area: t('tools.area'),
    rings: t('tools.rings'),
    text: t('tools.text'),
  };
  const shortcuts: Readonly<Record<Tool, string>> = {
    select: t('keys.select'),
    distance: t('keys.distance'),
    bearing: t('keys.bearing'),
    area: t('keys.area'),
    rings: t('keys.rings'),
    text: t('keys.text'),
  };
  const hints: Readonly<Record<Tool, string>> = {
    select: t('hints.select'),
    distance: t('hints.distance'),
    bearing: t('hints.bearing'),
    area: t('hints.area'),
    rings: t('hints.rings'),
    text: t('hints.text'),
  };
  return (
    <div className={styles['tools']}>
      <Toolbar label={t('tools.label')} orientation="vertical">
        {TOOLS.map((each) => (
          <IconButton
            key={each}
            label={names[each]}
            shortcut={shortcuts[each]}
            hint={hints[each]}
            icon={glyphOf(each)}
            isSelected={tool === each && !isSuspended}
            onPress={() => {
              // A second press of a tool puts it down.
              session.send({ type: 'choose', tool: tool === each ? 'select' : each }, false);
              map.focus();
            }}
          />
        ))}
      </Toolbar>
      <NumbersCard session={session} words={words} />
      {tool === 'rings' && <RingsCard session={session} words={words} />}
      <ReadoutChip map={map} session={session} settings={settings} words={words} />
      <LabelBox map={map} session={session} />
    </div>
  );
}
