/**
 * The section along the line and, for a sight line, whether B is seen from A (M2 plan 8).
 *
 * @remarks
 * Owns: the words of the answer.
 * Does not own: the chart and its readout (`section-view.tsx`) or the line on the map
 * (`terrain-toolbar.tsx`).
 * Runs in: Electron renderer.
 */
import { useMemo, useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { useHeights } from '@/entities/height-origin/index.ts';
import { GuideLink } from '@/shared/guide-door/index.ts';
import { Button } from '@/shared/ui/index.ts';
import { figuresOf, HIGHEST_TOLD_MM, type StandingObject } from '../lib/section.ts';
import { placeNames, titleOf, type PlaceNames } from '../lib/names.ts';
import { MOST_REACH_M, type LineAnswer } from '../model/answers.ts';
import { terrainToolsOf } from '../model/terrain-tools.ts';
import { BlockSwitch } from './block-switch.tsx';
import { CardHeader } from './card-header.tsx';
import { DataLine } from './data-line.tsx';
import { HeightFields } from './height-fields.tsx';
import { KeptMenu } from './kept-menu.tsx';
import { KeptNames } from './kept-names.tsx';
import { SectionButtons } from './section-buttons.tsx';
import { SectionView } from './section-view.tsx';
import { Swatch } from './swatch.tsx';
import styles from './terrain-tools.module.css';
import type { AnswerCardProps, SectionCardProps } from './tool-props.ts';
import { useDirection } from './use-direction.ts';
import { useFold } from './use-fold.ts';
import { useLength, useMetres } from './use-metres.ts';
import { useNames } from './use-names.ts';
import { useSectionView, type ShownSection } from './use-section-view.ts';
import { useSectionWords } from './use-section-words.ts';

/** The answer in one line, and what it rests on in a second one. */
function useSightWords(names: PlaceNames): (
  answer: Pick<LineAnswer, 'blockedBy'> & { readonly sight: NonNullable<LineAnswer['sight']> },
) => {
  readonly main: string;
  readonly detail: string;
  readonly tone: 'good' | 'warn' | 'bad' | 'quiet';
} {
  const { t } = useTranslation('terrain-tools');
  const metres = useMetres();
  return ({ sight, blockedBy }) => {
    const { minClearMm, marginMm, firstBlockDistMm, requiredMm, overGround } = sight;
    const error =
      marginMm === null
        ? t('sight.errorNotStated')
        : t('sight.margin', { metres: metres(marginMm, 1) });
    const gap = t('sight.gap', { metres: metres(minClearMm, 1) });
    const distance = firstBlockDistMm === null ? '' : metres(firstBlockDistMm);
    const reach = requiredMm > HIGHEST_TOLD_MM ? 'far' : 'near';
    const needed = reach === 'far' ? metres(HIGHEST_TOLD_MM) : metres(Math.max(0, requiredMm), 1);
    const block =
      firstBlockDistMm === null
        ? ''
        : t('sight.blocked', { ...names, distance, height: needed, reach });
    // A key is written out where it is used.
    const height = blockedBy === null ? '' : metres(blockedBy.heightMm);
    const by =
      blockedBy === null
        ? ''
        : {
            building: t('sight.by.building', { ...names, distance, height }),
            trees: t('sight.by.trees', { ...names, distance, height }),
            either: t('sight.by.either', { ...names, distance, height }),
          }[blockedBy.kind];
    const isShown = <T extends string>(all: Readonly<Record<StandingObject['kind'], T>>): T =>
      all[blockedBy?.kind ?? 'either'];
    switch (sight.class) {
      case 'visible':
        return { main: t('sight.seen', { ...names }), detail: `${gap} ${error}`, tone: 'good' };
      case 'marginal-visible':
        return {
          main: t('sight.marginalSeen', { ...names }),
          detail: `${gap} ${error}`,
          tone: 'warn',
        };
      case 'marginal-hidden':
        return {
          main: t('sight.marginalHidden', { ...names }),
          detail: `${block} ${error}`,
          tone: 'warn',
        };
      case 'probably-hidden': {
        const bare =
          overGround?.class === 'visible'
            ? t('sight.overGround', { ...names, metres: metres(overGround.minClearMm, 1) })
            : t('sight.overGroundUncertain', { ...names });
        const main = isShown({
          building: t('sight.probably.building'),
          trees: t('sight.probably.trees'),
          either: t('sight.probably.either'),
        });
        return { main, detail: `${by === '' ? block : by} ${bare}`, tone: 'bad' };
      }
      case 'hidden': {
        const groundAt = overGround?.firstBlockDistMm ?? null;
        const detail =
          by === '' || groundAt === null
            ? `${block} ${error}`
            : `${by} ${t('sight.byGround', { ...names, distance: metres(groundAt), height: needed, reach })}`;
        return { main: t('sight.hidden', { ...names }), detail, tone: 'bad' };
      }
      case 'unknown':
        return { main: t('sight.unknown'), detail: t('sight.unknownDetail'), tone: 'quiet' };
    }
  };
}

/** The line with the names of its ends; the same object until one of them is another. */
function useShown(line: LineAnswer | null, a: string, b: string): ShownSection | null {
  return useMemo(
    () => (line === null ? null : { section: line.section, placeAt: line.placeAt, along: [a, b] }),
    [line, a, b],
  );
}

export function SectionCard(props: SectionCardProps & AnswerCardProps) {
  const { map, terrain, api } = props;
  const { t } = useTranslation('terrain-tools');
  const { t: guide } = useTranslation('guide');
  const [tools] = useState(() => terrainToolsOf(map, terrain, api.settings));
  const state = useSyncExternalStore(tools.store.subscribe, tools.store.getState);
  const { tool, places, line, lineProblem, openLine, naming } = state;
  const kept = state.kept.find(({ id }) => id === openLine);
  const usual = useNames();
  const names = placeNames(kept, usual);
  const { a, b } = names;
  const { blockMode } = useSyncExternalStore(
    tools.settings.store.subscribe,
    tools.settings.store.getState,
  );
  const metres = useMetres();
  const lengthOf = useLength();
  const heights = useHeights(api.settings);
  const wordsOf = useSightWords(names);
  const isInUse = tool === 'sight' || tool === 'profile';
  const isShown = isInUse || places.line !== null;
  const fold = useFold(map, 'section', isShown, isInUse ? tool : openLine);
  const shown = useShown(line, a, b);
  // On a sight line the ground in the way is red already.
  const hasSlopes = line?.sight == null;
  const view = useSectionView(props, shown, { overlayId: 'section-line', hasSlopes });
  const sectionWords = useSectionWords(view, heights, api.settings);
  const direction = useDirection(api.settings);
  if (!isShown) return null;

  const kind = line?.kind ?? (tool === 'profile' ? 'profile' : 'sight');
  const title = kind === 'profile' ? t('tools.profile') : t('tools.sight');
  const section = line?.section;
  const words = line?.sight == null ? null : wordsOf({ ...line, sight: line.sight });
  const figures = section === undefined ? null : figuresOf(section);
  const problemOf = (problem: NonNullable<typeof lineProblem>): string => {
    switch (problem) {
      case 'outside':
        return t('problems.outside');
      case 'far':
        return t('problems.far', { km: MOST_REACH_M / 1000 });
      case 'near':
        return t('problems.near');
      case 'failed':
      case 'memory':
        return t('problems.failed');
    }
  };
  const status =
    lineProblem !== null
      ? problemOf(lineProblem)
      : places.line === null
        ? t('line.first')
        : t('line.second');
  const summary =
    figures === null
      ? ''
      : t('line.figures', {
          length: lengthOf(section?.lengthMm ?? 0),
          lowest: heights.short(figures.lowestMm),
          highest: heights.short(figures.highestMm),
          climb: metres(figures.climbMm),
          descent: metres(figures.descentMm),
        });
  const aim = line?.sight == null ? '' : direction(line, places.line, a, b);
  const counted = heights.from === '' ? '' : ` ${t('origin.countedFrom', { from: heights.from })}`;
  const heldEnd = places.held === null || places.held === 'observer' ? null : places.held;
  const heldText = heldEnd === null ? null : t('line.held', { end: names[heldEnd] });
  const inside = line?.isInside;
  const insideText =
    inside?.a === true && inside.b
      ? t('line.insideBoth', { a, b })
      : inside?.a === true || inside?.b === true
        ? t('line.inside', { end: inside.a ? a : b })
        : null;
  const brief =
    section === undefined || heldText !== null ? (
      (heldText ?? status)
    ) : (
      <>
        <strong className={styles['answer']} data-tone={words?.tone}>
          {words?.main ?? lengthOf(section.lengthMm)}
        </strong>{' '}
        {words?.detail ?? `${summary}${counted}`}
      </>
    );
  return (
    <section
      className={`${styles['card'] ?? ''} ${styles['wide'] ?? ''}`}
      data-folded={fold.isFolded || undefined}
      aria-label={title}
    >
      <CardHeader
        title={title}
        fold={fold}
        brief={brief}
        closeLabel={kept === undefined ? t('line.close') : t('kept.close')}
        doesClear={kept === undefined}
        onClose={() => {
          tools.clearLine();
          if (isInUse) tools.choose(null);
        }}
      >
        {kept === undefined && section !== undefined && places.line?.b != null && (
          <Button
            variant="primary"
            onPress={() => {
              tools.keep('line');
            }}
          >
            {t('kept.keep')}
          </Button>
        )}
        {section !== undefined && (
          <SectionButtons
            markingOf={props.markingOf}
            view={view}
            words={sectionWords}
            api={api}
            terrain={terrain}
            title={kept === undefined ? title : titleOf(kept, usual)}
            lines={
              words === null
                ? [`${summary}.${counted}`]
                : [words.main, words.detail, ...(aim === '' ? [] : [aim])]
            }
          />
        )}
        {kept !== undefined && <KeptMenu kept={kept} tools={tools} />}
      </CardHeader>
      {fold.isFolded ? null : (
        <>
          {kept !== undefined && (
            <KeptNames
              key={`${String(kept.id)} ${String(naming)}`}
              kept={kept}
              tools={tools}
              isNaming={naming > 0}
            />
          )}
          {lineProblem === 'outside' &&
            places.line !== null &&
            props.wayOn([places.line.a, ...(places.line.b === null ? [] : [places.line.b])])}
          <div role="status">
            {section === undefined ? (
              <p className={styles['detail']}>{status}</p>
            ) : (
              <>
                {words !== null && (
                  <p className={styles['answer']} data-tone={words.tone}>
                    {words.main}
                  </p>
                )}
                <p className={styles['detail']}>
                  {`${words === null ? `${summary}.${counted}` : words.detail} ${sectionWords.scale}`}
                </p>
                {aim !== '' && <p className={styles['detail']}>{aim}</p>}
                {insideText !== null && <p className={styles['detail']}>{insideText}</p>}
                {heldText !== null && <p className={styles['detail']}>{heldText}</p>}
              </>
            )}
          </div>
          {section !== undefined && (
            <>
              <SectionView
                view={view}
                words={sectionWords}
                heights={heights}
                settings={api.settings}
                label={summary}
              />
              <p className={styles['detail']}>
                {t('line.cells', {
                  length: lengthOf(section.lengthMm),
                  cell: metres(section.cellMm, section.cellMm < 1000 ? 1 : 0),
                })}
              </p>
              {section.objects !== undefined && (
                <ul className={styles['slopes']} aria-label={t('line.standing')}>
                  <li>
                    <Swatch look={{ color: 'map-block-building', pattern: 'solid', opacity: 1 }} />
                    {t('line.buildings')}
                  </li>
                  <li>
                    <Swatch look={{ color: 'map-block-trees', pattern: 'solid', opacity: 1 }} />
                    {t('line.trees')}
                  </li>
                </ul>
              )}
              <DataLine terrain={terrain} blockMode={kind === 'sight' ? blockMode : null} />
            </>
          )}
          <BlockSwitch
            terrain={terrain}
            settings={tools.settings}
            isOfHeights={kind === 'profile'}
          />
          {/* In one row, so that the link does not make the card taller. */}
          <div className={styles['foot']}>
            {kind === 'sight' && (
              <div className={styles['fields']}>
                <HeightFields settings={tools.settings} />
              </div>
            )}
            <GuideLink to={kind === 'sight' ? 'sight' : 'profile'}>
              {guide('links.guide')}
            </GuideLink>
          </div>
        </>
      )}
    </section>
  );
}
