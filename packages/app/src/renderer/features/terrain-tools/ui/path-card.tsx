/**
 * The heights along a line that was drawn by measuring (M2 plan, T32).
 *
 * @remarks
 * Owns: its card, with the climb, the descent and the steepest part in words.
 * Does not own: the heights (`../model/drawn-lines.ts`), the chart and its marks on the map
 * (`section-view.tsx`, `use-section-view.ts`) or the line itself (`features/measure`).
 * Runs in: Electron renderer.
 */
import type { Geodetic } from '@miltiadis/domain';
import { useMemo, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { useHeights } from '@/entities/height-origin/index.ts';
import { roundedRise } from '@/shared/lib/index.ts';
import { distanceMmAt, figuresOf } from '../lib/section.ts';
import { drawnLinesOf, type OpenPath } from '../model/drawn-lines.ts';
import { CardHeader } from './card-header.tsx';
import { DataLine } from './data-line.tsx';
import { SectionButtons } from './section-buttons.tsx';
import { SectionView } from './section-view.tsx';
import styles from './terrain-tools.module.css';
import type { SectionCardProps } from './terrain-toolbar.tsx';
import { useFold } from './use-fold.ts';
import { useLength, useMetres } from './use-metres.ts';
import { useSectionView, type ShownSection } from './use-section-view.ts';
import { useSectionWords } from './use-section-words.ts';

function Card({ open, ...props }: SectionCardProps & { readonly open: OpenPath }) {
  const { map, terrain, api } = props;
  const { t } = useTranslation('terrain-tools');
  const drawn = drawnLinesOf(terrain);
  const { lines, answers } = useSyncExternalStore(drawn.store.subscribe, drawn.store.getState);
  const metres = useMetres();
  const lengthOf = useLength();
  const heights = useHeights(api.settings);
  const fold = useFold(map, 'path', true, null);
  const found = answers.get(open.id)?.[open.path];
  const answer = typeof found === 'object' ? found : null;
  const shown = useMemo((): ShownSection | null => {
    if (answer === null) return null;
    const { places } = answer;
    const placeAt = (part: number): Geodetic | null =>
      places[Math.round(part * (places.length - 1))] ?? null;
    return { section: answer.section, placeAt, along: answer };
  }, [answer]);
  const view = useSectionView(props, shown, { overlayId: 'drawn-line', hasSlopes: true });
  const words = useSectionWords(view, heights, api.settings);

  const section = answer?.section;
  const figures = section === undefined ? null : figuresOf(section);
  const steepest = answer?.steepest ?? null;
  const main =
    section === undefined || figures === null
      ? null
      : t('drawn.main', {
          length: lengthOf(section.lengthMm),
          up: metres(roundedRise(figures.climbMm / 1000) * 1000),
          down: metres(roundedRise(figures.descentMm / 1000) * 1000),
        });
  const range =
    figures === null
      ? ''
      : `${t('drawn.range', {
          lowest: heights.short(figures.lowestMm),
          highest: heights.short(figures.highestMm),
        })}${heights.from === '' ? '' : ` ${t('origin.countedFrom', { from: heights.from })}`}`;
  const steep =
    section === undefined || steepest === null
      ? t('drawn.flat')
      : t('drawn.steepest', {
          percent: String(Math.round(steepest.percent)),
          length: metres(distanceMmAt(section, steepest.to - steepest.from)),
          start: metres(distanceMmAt(section, steepest.from)),
        });
  const status =
    found === 'outside'
      ? t('drawn.outside')
      : found === 'failed'
        ? t('problems.failed')
        : found === undefined
          ? t('drawn.working')
          : t('sight.unknownDetail');
  const title = t('drawn.title', { name: lines.find(({ id }) => id === open.id)?.name ?? '' });
  return (
    <section
      className={`${styles['card'] ?? ''} ${styles['wide'] ?? ''}`}
      data-folded={fold.isFolded || undefined}
      aria-label={title}
    >
      <CardHeader
        title={title}
        fold={fold}
        brief={main ?? status}
        closeLabel={t('drawn.close')}
        onClose={drawn.close}
      >
        {main !== null && (
          <SectionButtons
            markingOf={props.markingOf}
            view={view}
            words={words}
            api={api}
            terrain={terrain}
            title={title}
            lines={[main, `${range} ${steep}`]}
          />
        )}
      </CardHeader>
      {fold.isFolded ? null : (
        <>
          <div role="status">
            {main === null ? (
              <p className={styles['detail']}>{status}</p>
            ) : (
              <>
                <p className={styles['answer']}>{main}</p>
                <p className={styles['detail']}>{`${range} ${steep} ${words.scale}`}</p>
                {answer?.hasGaps === true && <p className={styles['detail']}>{t('drawn.gaps')}</p>}
              </>
            )}
          </div>
          {main !== null && section !== undefined && (
            <>
              <SectionView
                view={view}
                words={words}
                heights={heights}
                settings={api.settings}
                label={`${main}. ${range} ${steep}`}
              />
              <p className={styles['detail']}>
                {t('drawn.approximate', {
                  cell: metres(section.cellMm, section.cellMm < 1000 ? 1 : 0),
                })}
              </p>
              <DataLine terrain={terrain} blockMode={null} />
            </>
          )}
        </>
      )}
    </section>
  );
}

/** The card of the drawn line whose heights are open. */
export function PathCard(props: SectionCardProps) {
  const { store } = drawnLinesOf(props.terrain);
  const open = useSyncExternalStore(store.subscribe, () => store.getState().open);
  return open === null ? null : (
    <Card key={`${String(open.id)} ${String(open.path)}`} {...props} open={open} />
  );
}
