/**
 * The section along the line and, for a sight line, whether B is seen from A (M2 plan 8).
 *
 * @remarks
 * Owns: the words of the answer, and the chart with its readout.
 * Does not own: painting (`../lib/paint-section.ts`), the same figures as a table (`section-table.tsx`) or
 * the line on the map (`terrain-toolbar.tsx`).
 * Runs in: Electron renderer.
 */
import { useMemo, useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/shared/ui/index.ts';
import { distanceMmAt, figuresOf } from '../lib/section.ts';
import { placeNames, type PlaceNames } from '../lib/names.ts';
import type { LineAnswer } from '../model/answers.ts';
import { terrainToolsOf } from '../model/terrain-tools.ts';
import { CardHeader } from './card-header.tsx';
import { DataLine } from './data-line.tsx';
import { HeightFields } from './height-fields.tsx';
import { KeptMenu } from './kept-menu.tsx';
import { KeptNames } from './kept-names.tsx';
import { SectionChart } from './section-chart.tsx';
import { SectionTable } from './section-table.tsx';
import styles from './terrain-tools.module.css';
import type { TerrainToolsProps } from './terrain-toolbar.tsx';
import { useFold } from './use-fold.ts';
import { useHeights } from './use-heights.ts';
import { useMetres } from './use-metres.ts';
import { useNames } from './use-names.ts';

/** The answer in one line, and what it rests on in a second one. */
function useSightWords(names: PlaceNames): (sight: NonNullable<LineAnswer['sight']>) => {
  readonly main: string;
  readonly detail: string;
  readonly tone: 'good' | 'warn' | 'bad' | 'quiet';
} {
  const { t } = useTranslation('terrain-tools');
  const metres = useMetres();
  return (sight) => {
    const { minClearMm, marginMm, firstBlockDistMm, requiredMm } = sight;
    const error =
      marginMm === null
        ? t('sight.errorNotStated')
        : t('sight.margin', { metres: metres(marginMm, 1) });
    const gap = t('sight.gap', { metres: metres(minClearMm, 1) });
    const block =
      firstBlockDistMm === null
        ? ''
        : t('sight.blocked', {
            ...names,
            distance: metres(firstBlockDistMm),
            height: metres(Math.max(0, requiredMm), 1),
          });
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
      case 'hidden':
        return { main: t('sight.hidden', { ...names }), detail: `${block} ${error}`, tone: 'bad' };
      case 'unknown':
        return { main: t('sight.unknown'), detail: t('sight.unknownDetail'), tone: 'quiet' };
    }
  };
}

export function SectionCard({ map, terrain, api }: TerrainToolsProps) {
  const { t } = useTranslation('terrain-tools');
  const [tools] = useState(() => terrainToolsOf(map, terrain, api.settings));
  const state = useSyncExternalStore(tools.store.subscribe, tools.store.getState);
  const { tool, places, line, lineProblem, openLine, naming } = state;
  const kept = state.kept.find(({ id }) => id === openLine);
  const names = placeNames(kept, useNames());
  const { a, b } = names;
  const ends = useMemo(() => [a, b] as const, [a, b]);
  const { blockMode } = useSyncExternalStore(
    tools.settings.store.subscribe,
    tools.settings.store.getState,
  );
  const [part, setPart] = useState<number | null>(null);
  const [isTable, setIsTable] = useState(false);
  const metres = useMetres();
  const heights = useHeights(api.settings);
  const wordsOf = useSightWords(names);
  const isInUse = tool === 'sight' || tool === 'profile';
  const isShown = isInUse || places.line !== null;
  const fold = useFold(map, 'section', isShown, isInUse ? tool : openLine);
  if (!isShown) return null;

  const kind = line?.kind ?? (tool === 'profile' ? 'profile' : 'sight');
  const title = kind === 'profile' ? t('tools.profile') : t('tools.sight');
  const section = line?.section;
  const words = line?.sight == null ? null : wordsOf(line.sight);
  const figures = section === undefined ? null : figuresOf(section);
  // The place is kept as a part of the length, since the line changes under the cursor.
  const last = section === undefined ? 0 : section.groundMm.length - 1;
  const cursor = part === null || section === undefined ? null : Math.round(part * last);
  const ground = cursor === null ? null : (section?.groundMm[cursor] ?? null);
  const status =
    lineProblem === 'outside'
      ? t('problems.outside')
      : lineProblem === 'failed'
        ? t('problems.failed')
        : places.line === null
          ? t('line.first')
          : t('line.second');
  const summary =
    figures === null
      ? ''
      : t('line.figures', {
          length: metres(section?.lengthMm ?? 0),
          lowest: heights.short(figures.lowestMm),
          highest: heights.short(figures.highestMm),
          climb: metres(figures.climbMm),
          descent: metres(figures.descentMm),
        });
  const counted = heights.from === '' ? '' : ` ${t('origin.countedFrom', { from: heights.from })}`;
  const brief =
    section === undefined ? (
      status
    ) : (
      <>
        <strong className={styles['answer']} data-tone={words?.tone}>
          {words?.main ?? metres(section.lengthMm)}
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
          <Button
            variant="ghost"
            isPressed={isTable}
            onPress={() => {
              setIsTable(!isTable);
            }}
          >
            {t('table.show')}
          </Button>
        )}
        {kept !== undefined && <KeptMenu kept={kept} tools={tools} isInCard />}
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
                  {words === null ? `${summary}.${counted}` : words.detail}
                </p>
                {places.held !== null && places.held !== 'observer' && (
                  <p className={styles['detail']}>{t('line.held', { end: names[places.held] })}</p>
                )}
              </>
            )}
          </div>
          {section !== undefined && (
            <>
              {isTable ? (
                <SectionTable section={section} heights={heights} />
              ) : (
                <SectionChart
                  section={section}
                  heights={heights}
                  along={ends}
                  label={summary}
                  cursor={cursor}
                  onCursor={(station) => {
                    setPart(last === 0 ? 0 : station / last);
                  }}
                />
              )}
              <p className={styles['detail']}>
                {cursor === null
                  ? t('line.cells', {
                      length: metres(section.lengthMm),
                      cell: metres(section.cellMm, section.cellMm < 1000 ? 1 : 0),
                    })
                  : t('line.cursor', {
                      distance: metres(distanceMmAt(section, cursor)),
                      ground: ground === null ? '—' : heights.full(ground, 1),
                    })}
              </p>
              <DataLine terrain={terrain} blockMode={kind === 'sight' ? blockMode : null} />
            </>
          )}
          {kind === 'sight' && (
            <div className={styles['fields']}>
              <HeightFields settings={tools.settings} />
            </div>
          )}
        </>
      )}
    </section>
  );
}
