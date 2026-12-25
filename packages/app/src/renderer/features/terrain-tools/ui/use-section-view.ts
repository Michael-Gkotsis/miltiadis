/**
 * What a card shows of a section, beside its answer (M2 plan, T60).
 *
 * @remarks
 * Owns: which of its views are on, the place that is read, the chosen part, the kinds of ground along the
 * line, and the marks of all this on the map.
 * Does not own: the section (`../model/`), painting it (`../lib/paint-section.ts`) or what is on the screen
 * (`section-view.tsx`).
 * Runs in: Electron renderer.
 */
import type { Geodetic } from '@miltiadis/domain';
import { useEffect, useMemo, useRef, useState } from 'react';
import { groundOf } from '@/entities/ground/index.ts';
import type { GeoJsonOverlay } from '@/shared/map-adapter/index.ts';
import { gradesOf } from '../lib/grade.ts';
import { groundPartsOf, groundRunsOf, type GroundRun } from '../lib/ground-runs.ts';
import type { PathMarks } from '../lib/paint-section.ts';
import { layoutOf } from '../lib/section-layout.ts';
import type { Section } from '../lib/section.ts';
import { sectionLayersOf, sectionMarksOf } from '../lib/section-overlay.ts';
import { CHART_HEIGHT } from './section-chart.tsx';
import type { TerrainToolsProps } from './terrain-toolbar.tsx';

/** What is shown: a section, and where its places are. */
export interface ShownSection {
  readonly section: Section;
  /** The place at a part of the length, 0 to 1. */
  readonly placeAt: (part: number) => Geodetic | null;
  /** The names of the ends, or the points of a drawn line; the same object until one is another. */
  readonly along: readonly [string, string] | PathMarks;
}

type Part = readonly [number, number];
type Toggle = 'isTrueScale' | 'hasSlopes' | 'isTable';

export interface SectionViewState {
  readonly shown: ShownSection | null;
  readonly isTrueScale: boolean;
  readonly hasSlopes: boolean;
  readonly isTable: boolean;
  readonly toggle: (which: Toggle) => void;
  /** The station that is read, or null. */
  readonly cursor: number | null;
  readonly read: (part: number) => void;
  readonly part: Part | null;
  readonly choosePart: (part: Part | null) => void;
  readonly grades: readonly (number | null)[];
  /** Empty until the ground along this line is known. */
  readonly runs: readonly GroundRun[];
  readonly width: number;
  readonly setWidth: (width: number) => void;
  /** How many times as large as lengths heights are drawn; null while no chart is on the screen. */
  readonly stretch: number | null;
}

/** The ground is asked for once a line has rested this long. */
const REST_MS = 200;
const NO_RUNS: readonly GroundRun[] = [];
const NO_GRADES: readonly number[] = [];

export function useSectionView(
  { map, terrain }: TerrainToolsProps,
  shown: ShownSection | null,
  options: {
    readonly overlayId: string;
    /** Whether slopes are shown until somebody says otherwise. */
    readonly hasSlopes: boolean;
  },
): SectionViewState {
  const { overlayId } = options;
  const [chosen, setChosen] = useState<Partial<Record<Toggle, boolean>>>({});
  const on = {
    isTrueScale: chosen.isTrueScale ?? false,
    hasSlopes: chosen.hasSlopes ?? options.hasSlopes,
    isTable: chosen.isTable ?? false,
  };
  // Kept as parts of the length, since the line changes under them.
  const [readAt, setReadAt] = useState<number | null>(null);
  const [part, setPart] = useState<Part | null>(null);
  const [width, setWidth] = useState(0);
  const [ground, setGround] = useState<{
    readonly of: ShownSection['placeAt'];
    readonly runs: readonly GroundRun[];
  } | null>(null);
  const section = shown?.section ?? null;
  const placeAt = shown?.placeAt ?? null;

  useEffect(() => {
    if (section === null || placeAt === null) return;
    let isGone = false;
    const rest = setTimeout(() => {
      const places = groundPartsOf(section.lengthMm, section.cellMm).map(placeAt);
      const known = places.filter((place) => place !== null);
      void groundOf(map, terrain)
        .kindsAt(known)
        .then((kinds) => {
          if (isGone) return;
          let next = 0;
          const all = places.map((place) => (place === null ? null : (kinds[next++] ?? null)));
          setGround({ of: placeAt, runs: groundRunsOf(all) });
        });
    }, REST_MS);
    return () => {
      isGone = true;
      clearTimeout(rest);
    };
  }, [map, terrain, section, placeAt]);

  const overlay = useRef<GeoJsonOverlay | null>(null);
  useEffect(() => {
    // With the drawings, and gone with them when their layer is switched off.
    const made = map.createGeoJsonOverlay(overlayId, 'measure', sectionLayersOf(overlayId));
    overlay.current = made;
    return () => {
      overlay.current = null;
      made.remove();
    };
  }, [map, overlayId]);
  useEffect(() => {
    overlay.current?.setData(sectionMarksOf(shown, readAt, part));
  }, [shown, readAt, part, overlayId]);

  const grades = useMemo(() => (section === null ? NO_GRADES : gradesOf(section)), [section]);
  const layout =
    section === null || on.isTable
      ? null
      : layoutOf(section, { width, height: CHART_HEIGHT }, on.isTrueScale);
  const last = section === null ? 0 : section.groundMm.length - 1;
  return {
    ...on,
    shown,
    toggle(which) {
      setChosen((before) => ({ ...before, [which]: !on[which] }));
    },
    cursor: readAt === null || section === null ? null : Math.round(readAt * last),
    read: setReadAt,
    part,
    choosePart: setPart,
    grades,
    runs: ground !== null && ground.of === placeAt ? ground.runs : NO_RUNS,
    width,
    setWidth,
    stretch: layout?.stretch ?? null,
  };
}
