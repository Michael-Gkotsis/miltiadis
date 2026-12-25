/**
 * The buttons of the terrain tools (M2 plan 8).
 *
 * @remarks
 * Owns: the three buttons and the input of the map.
 * Does not own: what the tools draw on the map (`../model/follow-tools.ts`), what they find
 * (`section-card.tsx`, `view-card.tsx`) or where the buttons stand (`widgets/map-canvas`).
 * Runs in: Electron renderer.
 */
import { useMemo, useState, useSyncExternalStore, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { Api } from '@/shared/api/index.ts';
import { useGuideOffers } from '@/shared/guide-door/index.ts';
import { useKeyOf } from '@/shared/lib/index.ts';
import type { MapAdapter } from '@/shared/map-adapter/index.ts';
import { IconButton, Toolbar } from '@/shared/ui/index.ts';
import type { TerrainClient } from '@/shared/worker-client/index.ts';
import { terrainToolsOf } from '../model/terrain-tools.ts';
import type { TerrainTool } from '../model/tool-points.ts';
import { useSlopeCommand } from './use-slope-command.ts';
import { useToolsInput } from './use-tools-input.ts';
import { useUnready } from './use-unready.ts';

/** What every part of the feature is given. */
export interface TerrainToolsProps {
  readonly map: MapAdapter;
  readonly terrain: TerrainClient;
  readonly api: Pick<Api, 'settings'>;
}

/** The cards of a section can also save it. */
export interface SectionCardProps extends TerrainToolsProps {
  readonly api: Pick<Api, 'settings' | 'export'>;
  /** The marking of the project, which every picture carries; empty for none. */
  readonly markingOf: () => string;
}

/** The glyphs of the mock-up's rail (`common.py`): eye, profile, viewshed. */
const GLYPHS: Readonly<Record<TerrainTool, ReactNode>> = {
  sight: (
    <>
      <path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  profile: <path d="M3 19l5-9 4 5 3-7 6 11z" />,
  view: (
    <>
      <path d="M12 12L3 5v14z" />
      <circle cx="12" cy="12" r="2" />
      <path d="M12 12l9-7v14z" />
    </>
  ),
};
const TOOLS: readonly TerrainTool[] = ['sight', 'profile', 'view'];

const glyphOf = (tool: TerrainTool): ReactNode => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    {GLYPHS[tool]}
  </svg>
);

export function TerrainToolbar({ map, terrain, api }: TerrainToolsProps) {
  const { t } = useTranslation('terrain-tools');
  const keyOf = useKeyOf();
  const [tools] = useState(() => terrainToolsOf(map, terrain, api.settings));
  const tool = useSyncExternalStore(tools.store.subscribe, () => tools.store.getState().tool);
  const unready = useUnready(terrain);
  const isReady = unready === null;
  useToolsInput(map, tools, unready);
  useSlopeCommand(map, terrain);
  const offers = useMemo(
    () =>
      Object.fromEntries(
        TOOLS.map((each) => {
          const start = (): void => {
            tools.choose(each);
            map.focus();
          };
          return [each, { icon: glyphOf(each), run: isReady ? start : null }];
        }),
      ),
    [map, tools, isReady],
  );
  useGuideOffers(offers);

  // A key is written out where it is used.
  const names: Readonly<Record<TerrainTool, string>> = {
    sight: t('tools.sight'),
    profile: t('tools.profile'),
    view: t('tools.view'),
  };
  const hints: Readonly<Record<TerrainTool, string>> = {
    sight: t('hints.sight'),
    profile: t('hints.profile'),
    view: t('hints.view'),
  };
  return (
    <Toolbar label={t('tools.label')} orientation="vertical">
      {TOOLS.map((each) => (
        <IconButton
          key={each}
          label={names[each]}
          shortcut={keyOf(each)}
          hint={unready ?? hints[each]}
          icon={glyphOf(each)}
          isSelected={tool === each}
          isDisabled={!isReady}
          onPress={() => {
            // A second press of a tool puts it down.
            tools.choose(tool === each ? null : each);
            map.focus();
          }}
        />
      ))}
    </Toolbar>
  );
}
