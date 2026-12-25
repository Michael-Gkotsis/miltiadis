/**
 * The buttons of the terrain tools and what the tools draw on the map (M2 plan 8).
 *
 * @remarks
 * Owns: the three buttons, the input of the map, and the overlay with the line, the places and what is
 * kept, on the raised ground also in the air.
 * Does not own: what the tools find (`section-card.tsx`, `view-card.tsx`) or where the buttons stand
 * (`widgets/map-canvas`).
 * Runs in: Electron renderer.
 */
import { useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useHeights } from '@/entities/height-origin/index.ts';
import type { Api } from '@/shared/api/index.ts';
import { useGuideOffers } from '@/shared/guide-door/index.ts';
import { formatMeasure, useKeyOf } from '@/shared/lib/index.ts';
import type { MapAdapter } from '@/shared/map-adapter/index.ts';
import { IconButton, Toolbar } from '@/shared/ui/index.ts';
import type { TerrainClient } from '@/shared/worker-client/index.ts';
import { arcsBeyond } from '../lib/edge.ts';
import { airLinesOf, hitOf } from '../lib/air.ts';
import { placeNames, titleOf } from '../lib/names.ts';
import { featuresOf, toolLayers, type Drawn } from '../lib/overlay.ts';
import { isOffMap } from '../model/kept.ts';
import { lengthText } from '../lib/length-text.ts';
import { areasOf } from '../model/areas.ts';
import { drawnLinesOf } from '../model/drawn-lines.ts';
import { terrainToolsOf } from '../model/terrain-tools.ts';
import type { TerrainTool } from '../model/tool-points.ts';
import type { WayOn } from './edge-notice.tsx';
import { useNames } from './use-names.ts';
import { useSlopeCommand } from './use-slope-command.ts';
import { useToolsInput } from './use-tools-input.ts';
import { useUnready } from './use-unready.ts';

/** What every part of the feature is given. */
export interface TerrainToolsProps {
  readonly map: MapAdapter;
  readonly terrain: TerrainClient;
  readonly api: Pick<Api, 'settings'>;
}

/** A card of an answer that a place off the pack leaves without one. */
export interface AnswerCardProps extends TerrainToolsProps {
  readonly wayOn: WayOn;
}

/** The cards of a section can also save it. */
export interface SectionCardProps extends AnswerCardProps {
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
  const { t, i18n } = useTranslation('terrain-tools');
  const heights = useHeights(api.settings);
  const keyOf = useKeyOf();
  const [tools] = useState(() => terrainToolsOf(map, terrain, api.settings));
  const [{ overview }] = useState(() => areasOf(map, terrain, api.settings));
  const tool = useSyncExternalStore(tools.store.subscribe, () => tools.store.getState().tool);
  const unready = useUnready(terrain);
  const isReady = unready === null;
  const words = useNames();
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

  useEffect(() => {
    const overlay = map.createGeoJsonOverlay('terrain-tools', 'analysis', toolLayers);
    /** How far along its line the eye is; null while it is on none. */
    const eyeOnLine = (): string | null => {
      const { open } = overview.store.getState();
      if (open?.kind !== 'along' || open.isWhole) return null;
      const { id, path } = open.line;
      const found = drawnLinesOf(terrain).store.getState().answers.get(id)?.[path];
      if (typeof found !== 'object') return null;
      return lengthText(t, i18n.language, (found.section.lengthMm * open.part) / 1000);
    };
    const metres = (mm: number): string =>
      t('metres', { value: formatMeasure(i18n.language, mm / 1000) });
    /** On the raised ground the height at which a line meets it is written beside the place. */
    const withHit = (each: Drawn): Drawn => {
      const hit = hitOf(each);
      if (hit === null) return each;
      const { heightMm, distanceMm, requiredMm } = hit;
      const far = { distance: metres(distanceMm), place: each.names.a };
      return {
        ...each,
        ...(heightMm === null
          ? {}
          : { hitLabel: t('air.hit', { height: heights.short(heightMm), ...far }) }),
        mastLabel: t('air.mast', { height: metres(requiredMm) }),
      };
    };
    const draw = (): void => {
      const { places, loose, line, view, kept, openLine, openView } = tools.store.getState();
      const ground = terrain.store.getState();
      const areSeveral = overview.store.getState().open?.kind === 'several';
      const drawn = kept
        .filter((each) => !isOffMap(each) && each.id !== openLine && each.id !== openView)
        .map((each): Drawn => {
          const isView = each.kind === 'view';
          // The card of several names its places by their titles, so the map must too.
          const usual = areSeveral ? { observer: titleOf(each, words) } : words;
          const { a, b } = placeNames(each, usual);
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
          observer:
            viewOpen === undefined
              ? (eyeOnLine() ?? words.observer)
              : placeNames(viewOpen, words).a,
        },
        // While a view shows, the rest of its circle beyond the pack.
        beyond:
          observer === null || view === null || ground.status !== 'ready'
            ? []
            : arcsBeyond(ground.frame, observer, tools.settings.store.getState().radiusM),
        ...{ lineLabel: lineOpen?.label ?? '', viewLabel: viewOpen?.label ?? '' },
      };
      const all = [...drawn, now];
      const isRaised = map.relief.get() !== null;
      overlay.setData(featuresOf(isRaised ? all.map(withHit) : all));
      map.air.setLines(isRaised ? all.flatMap(airLinesOf) : []);
    };
    draw();
    const stops = [
      tools.store.subscribe(draw),
      overview.store.subscribe(({ open }, before) => {
        if (open?.kind !== before.open?.kind) draw();
      }),
      map.relief.onChange(draw),
    ];
    return () => {
      for (const stop of stops) stop();
      overlay.remove();
      map.air.setLines([]);
    };
  }, [map, terrain, tools, overview, words, heights, t, i18n]);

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
