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
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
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
  /** The closed line round it, if it covers ground; the same object until it is another. */
  readonly edge: readonly Geodetic[] | null;
  /** The place to look from, and what of the drawing it is. */
  readonly from: { readonly at: Geodetic; readonly is: 'place' | 'start' | 'middle' };
}

/** So long a drawing rests before it is asked about: a slider or a drag goes by without a question. */
const REST_MS = 200;
/** Kinds beyond these are said as one. */
const MOST_KINDS = 4;

type GroundShares = readonly Share<GroundKind | null>[];

/** The answer to `ask` for the present `of`, asked once it has rested; null until it is there. */
function useAnswer<Of extends object, Answer>(
  of: Of | null,
  ask: (of: Of) => Promise<Answer>,
): Answer | null {
  const [found, setFound] = useState<{ readonly of: Of; readonly answer: Answer } | null>(null);
  useEffect(() => {
    if (of === null) return;
    let isGone = false;
    const rest = setTimeout(() => {
      void ask(of).then((answer) => {
        if (!isGone) setFound({ of, answer });
      });
    }, REST_MS);
    return () => {
      isGone = true;
      clearTimeout(rest);
    };
  }, [of, ask]);
  return found !== null && found.of === of ? found.answer : null;
}

/** The figures of the ground in the area and along the line of a drawing, as far as they are known. */
function useFigures({ map, terrain }: TerrainToolsProps, { id, isLine, edge }: DrawnGround) {
  // Another pack, or heights that came or went, is another question.
  const state = useSyncExternalStore(terrain.store.subscribe, terrain.store.getState);
  const teller = useMemo(() => groundOf(map, terrain), [map, terrain]);
  const asked = useMemo(() => (edge === null ? null : { edge, state }), [edge, state]);
  const area = useAnswer<NonNullable<typeof asked>, AreaFigures | Problem>(
    asked,
    useMemo(() => (of) => areaFiguresOf(terrain, teller, of.edge), [terrain, teller]),
  );
  const lines = drawnLinesOf(terrain);
  const way = useSyncExternalStore(lines.store.subscribe, () =>
    isLine ? lines.store.getState().answers.get(id)?.[0] : undefined,
  );
  const line = typeof way === 'object' ? way : null;
  const ground = useAnswer<PathAnswer, GroundShares>(
    edge === null ? line : null,
    useMemo(
      () =>
        async ({ section, places }) => {
          const parts = groundPartsOf(section.lengthMm, section.cellMm);
          const at = parts.map((part) => places[Math.round(part * (places.length - 1))]);
          return sharesOf(await teller.kindsAt(at.filter((place) => place !== undefined)));
        },
      [teller],
    ),
  );
  const problem = typeof area === 'string' ? area : typeof way === 'string' ? way : null;
  return { area: typeof area === 'object' ? area : null, line, ground, problem };
}

interface Row {
  readonly name: string;
  readonly text: string;
}

function useRows(props: TerrainToolsProps, drawing: DrawnGround) {
  const { t, i18n } = useTranslation('terrain-tools');
  const metres = useMetres();
  const heights = useHeights(props.api.settings);
  const { area, line, ground, problem } = useFigures(props, drawing);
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
  const along = line === null ? null : figuresOf(line.section);
  const span = area ?? along;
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
  if (line !== null) {
    const { section, steepest } = line;
    add(
      t('tells.steepest'),
      steepest === null
        ? t('tells.noSteep')
        : t('tells.steepFor', {
            percent: String(Math.round(steepest.percent)),
            length: metres(distanceMmAt(section, steepest.to - steepest.from)),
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

  const cellMm = area?.cellMm ?? line?.section.cellMm;
  const hasGaps = area?.hasGaps ?? line?.hasGaps ?? false;
  const notes = [
    cellMm === undefined
      ? ''
      : t('tells.approximate', { cell: metres(cellMm, cellMm < 1000 ? 1 : 0) }),
    heights.from === '' ? '' : t('origin.countedFrom', { from: heights.from }),
    hasGaps ? t('tells.gaps') : '',
  ];
  return { rows, note: notes.filter((each) => each !== '').join(' '), problem };
}

/** Nothing without a pack that has heights. */
export function DrawnFigures({
  drawing,
  ...props
}: TerrainToolsProps & { readonly drawing: DrawnGround }) {
  const { map, terrain, api } = props;
  const { t } = useTranslation('terrain-tools');
  const [tools] = useState(() => terrainToolsOf(map, terrain, api.settings));
  const { rows, note, problem } = useRows(props, drawing);
  const isReady = useSyncExternalStore(
    terrain.store.subscribe,
    () => terrain.store.getState().status === 'ready',
  );
  if (!isReady) return null;
  const { id, isLine, edge, from } = drawing;
  const looks = {
    place: t('tells.seenFromPlace'),
    start: t('tells.seenFromStart'),
    middle: t('tells.seenFromMiddle'),
  };
  const hasFigures = isLine || edge !== null;
  return (
    <section className={styles['tells']} aria-label={t('tells.title')}>
      <h4 className={styles['tellsTitle']}>{t('tells.title')}</h4>
      {hasFigures && rows.length === 0 && (
        <p className={styles['detail']}>
          {problem === null
            ? t('tells.working')
            : problem === 'outside'
              ? t('tells.outside')
              : t('problems.failed')}
        </p>
      )}
      {rows.length > 0 && (
        <>
          <dl className={styles['figures']}>
            {rows.map(({ name, text }) => (
              <div key={name}>
                <dt>{name}</dt>
                <dd>{text}</dd>
              </div>
            ))}
          </dl>
          <p className={styles['detail']}>{note}</p>
        </>
      )}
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
