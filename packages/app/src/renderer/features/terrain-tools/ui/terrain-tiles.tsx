/**
 * The terrain tools, as the card "Measure" of the bar at the top shows them (M2 plan 8, ADR-0101).
 *
 * @remarks
 * Owns: the tiles of the three tools and of the slopes, and the input of the map.
 * Does not own: what the tools draw on the map (`../model/follow-tools.ts`), what they find
 * (`section-card.tsx`, `view-card.tsx`) or the card with the tiles (`widgets/top-bar`).
 * Runs in: Electron renderer.
 */
import { useMemo, useState, useSyncExternalStore, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useGuideOffers } from '@/shared/guide-door/index.ts';
import { useCommandOf, useKeyOf } from '@/shared/lib/index.ts';
import { CardTile } from '@/shared/ui/index.ts';
import { slopeLayerOf } from '../model/slope-layer.ts';
import { terrainToolsOf } from '../model/terrain-tools.ts';
import type { TerrainTool } from '../model/tool-points.ts';
import type { TerrainToolsProps } from './tool-props.ts';
import { useSlopeCommand } from './use-slope-command.ts';
import { useToolsInput } from './use-tools-input.ts';
import { useUnready } from './use-unready.ts';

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

const SLOPE = (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M3 19h18L15 6zM15 6v13" />
  </svg>
);

const glyphOf = (tool: TerrainTool): ReactNode => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    {GLYPHS[tool]}
  </svg>
);

/** Feeds the tools from the map and the keys; it draws nothing, and is there as long as the map. */
export function TerrainInput({ map, terrain, api }: TerrainToolsProps) {
  const [tools] = useState(() => terrainToolsOf(map, terrain, api.settings));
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
  return null;
}

/** Gives the name and the glyph of a terrain tool. */
export function useTerrainFace(): (tool: TerrainTool) => {
  readonly label: string;
  readonly icon: ReactNode;
} {
  const { t } = useTranslation('terrain-tools');
  // A key is written out where it is used.
  const names: Readonly<Record<TerrainTool, string>> = {
    sight: t('tools.sight'),
    profile: t('tools.profile'),
    view: t('tools.view'),
  };
  return (tool) => ({ label: names[tool], icon: glyphOf(tool) });
}

/** The three tools and the slopes. */
export function TerrainTiles({ map, terrain, api }: TerrainToolsProps) {
  const { t } = useTranslation('terrain-tools');
  const keyOf = useKeyOf();
  const commandOf = useCommandOf();
  const faceOf = useTerrainFace();
  const [tools] = useState(() => terrainToolsOf(map, terrain, api.settings));
  const [slopes] = useState(() => slopeLayerOf(map, terrain));
  const tool = useSyncExternalStore(tools.store.subscribe, () => tools.store.getState().tool);
  const hasSlopes = useSyncExternalStore(
    slopes.store.subscribe,
    () => slopes.store.getState().isOn,
  );
  const unready = useUnready(terrain);
  const isReady = unready === null;
  const hints: Readonly<Record<TerrainTool, string>> = {
    sight: t('hints.sight'),
    profile: t('hints.profile'),
    view: t('hints.view'),
  };
  return (
    <>
      {TOOLS.map((each) => (
        <CardTile
          key={each}
          {...faceOf(each)}
          shortcut={keyOf(each)}
          hint={unready ?? hints[each]}
          isSelected={tool === each}
          isDisabled={!isReady}
          onPress={() => {
            tools.choose(each);
            map.focus();
          }}
        />
      ))}
      <CardTile
        {...commandOf('slopesLayer')}
        label={t('slope.label')}
        hint={unready ?? t('slope.description')}
        icon={SLOPE}
        isSelected={hasSlopes && isReady}
        isDisabled={!isReady}
        staysOpen
      />
    </>
  );
}
