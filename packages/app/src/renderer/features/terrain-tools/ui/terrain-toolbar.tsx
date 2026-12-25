/**
 * The buttons of the terrain tools and what the tools draw on the map (M2 plan 8).
 *
 * @remarks
 * Owns: the three buttons, the input of the map, and the overlay with the line, the places and what is
 * kept.
 * Does not own: what the tools find (`section-card.tsx`, `view-card.tsx`) or where the buttons stand
 * (`widgets/map-canvas`).
 * Runs in: Electron renderer.
 */
import { useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { Api } from '@/shared/api/index.ts';
import { useGuideOffers } from '@/shared/guide-door/index.ts';
import type { MapAdapter } from '@/shared/map-adapter/index.ts';
import { IconButton, Toolbar } from '@/shared/ui/index.ts';
import type { TerrainClient } from '@/shared/worker-client/index.ts';
import { placeNames } from '../lib/names.ts';
import { featuresOf, TOOL_LAYERS, type Drawn } from '../lib/overlay.ts';
import { isOffMap } from '../model/kept.ts';
import { terrainToolsOf } from '../model/terrain-tools.ts';
import type { TerrainTool } from '../model/tool-points.ts';
import { useNames } from './use-names.ts';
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
  const [tools] = useState(() => terrainToolsOf(map, terrain, api.settings));
  const tool = useSyncExternalStore(tools.store.subscribe, () => tools.store.getState().tool);
  const unready = useUnready(terrain);
  const isReady = unready === null;
  const words = useNames();
  useToolsInput(map, tools);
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

  useEffect(() => {
    const overlay = map.createGeoJsonOverlay('terrain-tools', 'analysis', TOOL_LAYERS);
    const draw = (): void => {
      const { places, loose, line, kept, openLine, openView } = tools.store.getState();
      const drawn = kept
        .filter((each) => !isOffMap(each) && each.id !== openLine && each.id !== openView)
        .map((each): Drawn => {
          const { a, b } = placeNames(each, words);
          const isView = each.kind === 'view';
          return {
            line: isView ? null : { a: each.a, b: each.b },
            ...{ answer: each.line, observer: isView ? each.a : null, held: null },
            ...{ names: { a, b, observer: a }, lineLabel: each.label, viewLabel: each.label },
          };
        });
      const [lineOpen, viewOpen] = [openLine, openView].map((id) =>
        kept.find((each) => each.id === id),
      );
      const { observer, held } = places;
      const now: Drawn = {
        line: places.line === null ? null : { a: places.line.a, b: places.line.b ?? loose },
        ...{ answer: line, observer, held },
        names: {
          ...placeNames(lineOpen, words),
          observer: viewOpen === undefined ? words.observer : placeNames(viewOpen, words).a,
        },
        ...{ lineLabel: lineOpen?.label ?? '', viewLabel: viewOpen?.label ?? '' },
      };
      overlay.setData(featuresOf([...drawn, now]));
    };
    draw();
    const stop = tools.store.subscribe(draw);
    return () => {
      stop();
      overlay.remove();
    };
  }, [map, tools, words]);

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
  const shortcuts: Readonly<Record<TerrainTool, string>> = {
    sight: t('keys.sight'),
    profile: t('keys.profile'),
    view: t('keys.view'),
  };
  return (
    <Toolbar label={t('tools.label')} orientation="vertical">
      {TOOLS.map((each) => (
        <IconButton
          key={each}
          label={names[each]}
          shortcut={shortcuts[each]}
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
