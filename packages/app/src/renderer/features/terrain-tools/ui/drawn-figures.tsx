/**
 * What the pack says of the ground under one drawing, in its card (M2 plan, T84).
 *
 * @remarks
 * Owns: the rows of heights, climb, slopes and kinds of ground, and starting a profile or a view from it.
 * Does not own: the drawing (`features/measure`; `widgets/layers-panel` joins the two) or the figures
 * (`../model/area-figures.ts`, `../model/drawn-lines.ts`).
 * Runs in: Electron renderer.
 *
 * Nothing is asked for until the card of a drawing is open, and then once the drawing has rested.
 */
import type { Geodetic } from '@miltiadis/domain';
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { formatMeasure, roundedRise } from '@/shared/lib/index.ts';
import { Button } from '@/shared/ui/index.ts';
import type { GradeClass } from '../lib/grade.ts';
import type { GroundKind } from '../lib/ground-kinds.ts';
import { groundPartsOf } from '../lib/ground-runs.ts';
import { kindWord } from '../lib/ground-words.ts';
import { distanceMmAt, figuresOf } from '../lib/section.ts';
import type { Problem } from '../model/answers.ts';
import { areaFiguresOf, sharesOf, type AreaFigures, type Share } from '../model/area-figures.ts';
import { drawnLinesOf, type PathAnswer } from '../model/drawn-lines.ts';
import { groundOf } from '../model/ground.ts';
import { terrainToolsOf } from '../model/terrain-tools.ts';
import type { TerrainToolsProps } from './terrain-toolbar.tsx';
import styles from './terrain-tools.module.css';
import { useHeights } from './use-heights.ts';
import { useMetres } from './use-metres.ts';

/** A drawing as these figures need it. */
export interface DrawnGround {
  readonly id: number;
  /** Heights run along it: `drawnLinesOf` was given it. */
  readonly isLine: boolean;
  /** The closed lines round what it covers, if it covers ground; the same object until it is another. */
  readonly edges: readonly (readonly Geodetic[])[];
  /** The place to look from, and what of the drawing it is. */
  readonly from: { readonly at: Geodetic; readonly is: 'place' | 'start' | 'middle' };
}

/** So long a drawing rests before it is asked about: a slider or a drag goes by without a question. */
const REST_MS = 200;
/** Kinds beyond these are said as one. */
const MOST_KINDS = 4;

type GroundShares = readonly Share<GroundKind | null>[];

interface Answered<Answer> {
  /** Null until there is one; the last one while the next is worked out. */
  readonly answer: Answer | null;
  readonly isWorking: boolean;
}

/** What `ask` answers for the present `of`, asked once it has rested; nothing is asked for null. */
function useAnswer<Of extends object, Answer>(
  of: Of | null,
  ask: (of: Of, isWanted: () => boolean) => Promise<Answer>,
): Answered<Answer> {
  const [found, setFound] = useState<{ readonly of: Of; readonly answer: Answer } | null>(null);
  useEffect(() => {
    if (of === null) return;
    let isGone = false;
    const rest = setTimeout(() => {
      void ask(of, () => !isGone).then((answer) => {
        if (!isGone) setFound({ of, answer });
      });
    }, REST_MS);
    return () => {
      isGone = true;
      clearTimeout(rest);
    };
  }, [of, ask]);
  if (of === null) return { answer: null, isWorking: false };
  return { answer: found?.answer ?? null, isWorking: found?.of !== of };
}

/** What is known along every way of a line, its branches too. */
function useWays({ terrain }: TerrainToolsProps, id: number) {
  const { store } = drawnLinesOf(terrain);
  const state = useSyncExternalStore(store.subscribe, store.getState);
  const answers = state.answers.get(id);
  const key = state.lines.find((each) => each.id === id)?.key;
  const known = useMemo(
    () => answers?.filter((way): way is PathAnswer => typeof way === 'object') ?? null,
    [answers],
  );
  return {
    ways: known === null || known.length === 0 ? null : known,
    problem: answers?.find((way) => typeof way === 'string') ?? null,
    isWorking: key === undefined || state.answered.get(id) !== key,
  };
}

/** The figures of the ground in the area and along the line of a drawing, as far as they are known. */
function useFigures(props: TerrainToolsProps, { id, isLine, edges }: DrawnGround) {
  const { map, terrain } = props;
  // Another pack, or heights that came or went, is another question.
  const state = useSyncExternalStore(terrain.store.subscribe, terrain.store.getState);
  const teller = useMemo(() => groundOf(map, terrain), [map, terrain]);
  const isCovering = edges.length > 0;
  const asked = useMemo(() => (isCovering ? { edges, state } : null), [isCovering, edges, state]);
  const area = useAnswer<NonNullable<typeof asked>, AreaFigures | Problem>(
    asked,
    useCallback(
      (of, isWanted) => areaFiguresOf(terrain, teller, of.edges, isWanted),
      [terrain, teller],
    ),
  );
  const line = useWays(props, id);
  const ways = isLine ? line.ways : null;
  const ground = useAnswer<readonly PathAnswer[], GroundShares>(
    isCovering ? null : ways,
    useCallback(
      async (of) => {
        const at = of.flatMap(({ section, places }) =>
          groundPartsOf(section.lengthMm, section.cellMm).map(
            (part) => places[Math.round(part * (places.length - 1))],
          ),
        );
        return sharesOf(await teller.kindsAt(at.filter((place) => place !== undefined)));
      },
      [teller],
    ),
  );
  const found = area.answer;
  return {
    area: typeof found === 'object' ? found : null,
    ways,
    ground: ground.answer,
    problem: typeof found === 'string' ? found : isLine ? line.problem : null,
    isWorking: area.isWorking || ground.isWorking || (isLine && line.isWorking),
  };
}

/** The figures along all ways of a line together: what is climbed on each adds up. */
function alongAll(ways: readonly PathAnswer[]) {
  const each = ways.map(({ section }) => figuresOf(section)).filter((figures) => figures !== null);
  const [first] = each;
  if (first === undefined) return null;
  return each.slice(1).reduce(
    (all, one) => ({
      lowestMm: Math.min(all.lowestMm, one.lowestMm),
      highestMm: Math.max(all.highestMm, one.highestMm),
      climbMm: all.climbMm + one.climbMm,
      descentMm: all.descentMm + one.descentMm,
    }),
    first,
  );
}

/** The steepest part of any of `ways`, and how long it is. */
function steepestOfAll(ways: readonly PathAnswer[]) {
  return ways.reduce<{ readonly percent: number; readonly lengthMm: number } | null>(
    (most, { section, steepest }) =>
      steepest === null || (most !== null && most.percent >= steepest.percent)
        ? most
        : {
            percent: steepest.percent,
            lengthMm: distanceMmAt(section, steepest.to - steepest.from),
          },
    null,
  );
}

interface Row {
  readonly name: string;
  readonly text: string;
}

function useRows(props: TerrainToolsProps, drawing: DrawnGround) {
  const { t, i18n } = useTranslation('terrain-tools');
  const metres = useMetres();
  const heights = useHeights(props.api.settings);
  const { area, ways, ground, problem, isWorking } = useFigures(props, drawing);
  const isCovering = drawing.edges.length > 0;
  const percent = (share: number): string =>
    share < 0.01
      ? t('tells.underOne')
      : t('tells.percent', { value: formatMeasure(i18n.language, share * 100) });
  const slopeWords: Readonly<Record<GradeClass, string>> = {
    flat: t('tells.slopes.flat'),
    gentle: t('tells.slopes.gentle'),
    steep: t('tells.slopes.steep'),
    verySteep: t('tells.slopes.verySteep'),
  };
  const groundText = (shares: GroundShares): string => {
    const [most, rest] = [shares.slice(0, MOST_KINDS), shares.slice(MOST_KINDS)];
    const parts = most.map(({ kind, share }) =>
      t('tells.share', {
        name: kind === null ? t('tells.notKnown') : kindWord(t, kind),
        share: percent(share),
      }),
    );
    const other = rest.reduce((sum, { share }) => sum + share, 0);
    if (rest.length > 0)
      parts.push(t('tells.share', { name: t('tells.other'), share: percent(other) }));
    return parts.join(', ');
  };

  const rows: Row[] = [];
  const add = (name: string, text: string | null): void => {
    if (text !== null && text !== '') rows.push({ name, text });
  };
  const along = ways === null ? null : alongAll(ways);
  // Of what covers ground the heights are those of all of it, never only of the line in its middle.
  const span = isCovering ? area : along;
  const range =
    span === null
      ? null
      : t('tells.range', {
          lowest: heights.short(span.lowestMm),
          highest: heights.short(span.highestMm),
        });
  add(t('tells.heights'), range);
  if (area !== null) add(t('tells.mean'), heights.short(area.meanMm));
  if (along !== null) {
    add(
      t('tells.climb'),
      t('tells.upAndDown', {
        up: metres(roundedRise(along.climbMm / 1000) * 1000),
        down: metres(roundedRise(along.descentMm / 1000) * 1000),
      }),
    );
  }
  if (ways !== null) {
    const steepest = steepestOfAll(ways);
    add(
      t('tells.steepest'),
      steepest === null
        ? t('tells.noSteep')
        : t('tells.steepFor', {
            percent: String(Math.round(steepest.percent)),
            length: metres(steepest.lengthMm),
          }),
    );
  }
  if (area !== null) {
    const slopes = area.slopes.map(({ kind, share }) =>
      t('tells.share', { name: slopeWords[kind], share: percent(share) }),
    );
    add(t('tells.slope'), slopes.join(', '));
  }
  const shares = area?.ground ?? ground;
  if (shares !== null) add(t('tells.ground'), groundText(shares));

  const cells = [area?.everyMm ?? 0, ...(ways ?? []).map(({ section }) => section.cellMm)];
  const cellMm = Math.max(...cells);
  const hasGaps = area?.hasGaps === true || ways?.some((way) => way.hasGaps) === true;
  const trouble =
    problem === null ? '' : problem === 'outside' ? t('tells.outside') : t('problems.failed');
  const notes = isWorking
    ? [t('tells.working')]
    : [
        trouble,
        rows.length === 0
          ? ''
          : t('tells.approximate', { cell: metres(cellMm, cellMm < 1000 ? 1 : 0) }),
        heights.from === '' ? '' : t('origin.countedFrom', { from: heights.from }),
        hasGaps ? t('tells.gaps') : '',
      ];
  return { rows, note: notes.filter((each) => each !== '').join(' ') };
}

/** Nothing without a pack that has heights. */
export function DrawnFigures({
  drawing,
  ...props
}: TerrainToolsProps & { readonly drawing: DrawnGround }) {
  const { map, terrain, api } = props;
  const { t } = useTranslation('terrain-tools');
  const [tools] = useState(() => terrainToolsOf(map, terrain, api.settings));
  const { rows, note } = useRows(props, drawing);
  const isReady = useSyncExternalStore(
    terrain.store.subscribe,
    () => terrain.store.getState().status === 'ready',
  );
  if (!isReady) return null;
  const { id, isLine, edges, from } = drawing;
  const looks = {
    place: t('tells.seenFromPlace'),
    start: t('tells.seenFromStart'),
    middle: t('tells.seenFromMiddle'),
  };
  return (
    <section className={styles['tells']} aria-label={t('tells.title')}>
      <h4 className={styles['tellsTitle']}>{t('tells.title')}</h4>
      {rows.length > 0 && (
        <dl className={styles['figures']}>
          {rows.map(({ name, text }) => (
            <div key={name}>
              <dt>{name}</dt>
              <dd>{text}</dd>
            </div>
          ))}
        </dl>
      )}
      {(isLine || edges.length > 0) && <p className={styles['detail']}>{note}</p>}
      <div className={styles['tellsButtons']}>
        {isLine && (
          <Button
            onPress={() => {
              drawnLinesOf(terrain).open({ id, path: 0 });
            }}
          >
            {t('tells.profile')}
          </Button>
        )}
        <Button
          onPress={() => {
            tools.from('view', from.at);
          }}
        >
          {looks[from.is]}
        </Button>
      </div>
    </section>
  );
}
