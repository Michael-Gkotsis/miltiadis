/**
 * What several places see together, and what is seen from the whole of a drawn line (M2 plan, T63, T64).
 *
 * @remarks
 * Owns: the words and figures of both, the choice of the places, and asking for one more.
 * Does not own: the raster on the map (`../model/overview.ts`) or the view from one place of the line
 * (`view-card.tsx`).
 * Runs in: Electron renderer.
 */
import { useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { formatMeasure } from '@/shared/lib/index.ts';
import { Button, Switch } from '@/shared/ui/index.ts';
import { SEEN_SWATCHES, VIEW_SWATCHES, type Swatch as Look } from '../lib/looks.ts';
import { titleOf } from '../lib/names.ts';
import type { SeenStep } from '../lib/seen-steps.ts';
import { areasOf } from '../model/areas.ts';
import { isOffMap } from '../model/kept.ts';
import type { Overview, OverviewState } from '../model/overview.ts';
import { terrainToolsOf } from '../model/terrain-tools.ts';
import { AlongControls, useLineName } from './along-controls.tsx';
import { CardHeader } from './card-header.tsx';
import { DataLine } from './data-line.tsx';
import { HeightFields } from './height-fields.tsx';
import { StrengthSlider } from './strength-slider.tsx';
import { Swatch } from './swatch.tsx';
import styles from './terrain-tools.module.css';
import type { TerrainToolsProps } from './terrain-toolbar.tsx';
import { useFold } from './use-fold.ts';
import { useMetres } from './use-metres.ts';
import { useNames } from './use-names.ts';

interface Row {
  readonly id: string;
  readonly look: Look;
  readonly label: string;
  readonly count: number;
}

/** The classes of an answer, the most places first. */
function useRows({ open, answer }: Pick<OverviewState, 'open' | 'answer'>): readonly Row[] {
  const { t } = useTranslation('terrain-tools');
  if (answer === null || open === null) return [];
  // A key is written out where it is used.
  const labels: Readonly<Record<SeenStep['id'], string>> = {
    one: t('several.one'),
    two: t('several.two'),
    more: t('several.more'),
    some: t('along.some'),
    tenth: t('along.tenth'),
    quarter: t('along.quarter'),
    half: t('along.half'),
  };
  const rest =
    open.kind === 'several'
      ? { marginal: t('several.uncertain'), hidden: t('several.hidden') }
      : { marginal: t('along.uncertain'), hidden: t('along.hidden') };
  const { steps, counts } = answer;
  const countAt = (index: number): number => counts[index] ?? 0;
  const rows = [
    ...steps
      .map(({ id, shade }, i) => ({
        id,
        look: SEEN_SWATCHES[shade],
        label: labels[id],
        count: countAt(i),
      }))
      .reverse(),
    ...(['marginal', 'hidden'] as const).map((id, i) => ({
      id,
      look: VIEW_SWATCHES[id],
      label: rest[id],
      count: countAt(steps.length + i),
    })),
  ];
  const unknown = countAt(steps.length + 2);
  return unknown === 0
    ? rows
    : [
        ...rows,
        {
          id: 'unknown',
          look: VIEW_SWATCHES.unknown,
          label: open.kind === 'several' ? t('several.unknown') : t('along.unknown'),
          count: unknown,
        },
      ];
}

type SeveralOpen = Extract<Overview, { readonly kind: 'several' }>;

/** The kept views to choose from, each with what it sees by itself, and a new place. */
function PlaceChoice({
  open,
  answer,
  ...props
}: TerrainToolsProps & Pick<OverviewState, 'answer'> & { readonly open: SeveralOpen }) {
  const { map, terrain, api } = props;
  const { t, i18n } = useTranslation('terrain-tools');
  const [tools] = useState(() => terrainToolsOf(map, terrain, api.settings));
  const [{ overview }] = useState(() => areasOf(map, terrain, api.settings));
  const { kept, isPicking } = useSyncExternalStore(tools.store.subscribe, tools.store.getState);
  const words = useNames();
  const views = kept.filter((each) => each.kind === 'view' && !isOffMap(each));
  return (
    <>
      <div className={styles['chips']} role="group" aria-label={t('several.places')}>
        {views.map((view) => {
          const { id } = view;
          const isIn = open.ids.includes(id);
          const part = answer?.byId.get(id);
          const name = titleOf(view, words);
          const share =
            isIn && part !== undefined
              ? t('share', { percent: formatMeasure(i18n.language, 100 * part) })
              : '';
          return (
            <Button
              key={id}
              isPressed={isIn}
              onPress={() => {
                const ids = isIn ? open.ids.filter((each) => each !== id) : [...open.ids, id];
                // The last one stays: without a place there is nothing to show.
                if (ids.length > 0) overview.openSeveral(ids);
              }}
            >
              {share === '' ? name : t('several.chip', { name, share })}
            </Button>
          );
        })}
        <Button
          onPress={() => {
            if (isPicking) {
              tools.putPicked(null);
              return;
            }
            tools.pick((picked) => {
              const { open: now } = overview.store.getState();
              if (picked === null || now?.kind !== 'several') return;
              const id = picked.kept?.id ?? tools.addView(picked.at);
              if (!now.ids.includes(id)) overview.openSeveral([...now.ids, id]);
            });
            map.focus();
          }}
        >
          {isPicking ? t('several.cancel') : t('several.add')}
        </Button>
      </div>
      {isPicking && (
        <p className={styles['detail']} role="status">
          {t('several.tap')}
        </p>
      )}
    </>
  );
}

function Card({
  state,
  open,
  ...props
}: TerrainToolsProps & { readonly state: OverviewState; readonly open: Overview }) {
  const { map, terrain, api } = props;
  const { t, i18n } = useTranslation('terrain-tools');
  const [tools] = useState(() => terrainToolsOf(map, terrain, api.settings));
  const [{ overview }] = useState(() => areasOf(map, terrain, api.settings));
  const { answer, problem, isWorking } = state;
  const { showDeadGround, blockMode } = useSyncExternalStore(
    tools.settings.store.subscribe,
    tools.settings.store.getState,
  );
  const line = open.kind === 'along' ? open.line : null;
  const lineName = useLineName(terrain, line);
  const metres = useMetres();
  const fold = useFold(map, 'overview', true, open.kind);
  const rows = useRows(state);
  const all = rows.reduce((sum, { count }) => sum + count, 0);
  const share = (count: number): string =>
    all === 0 ? '' : t('share', { percent: formatMeasure(i18n.language, (100 * count) / all, 1) });
  const title = open.kind === 'several' ? t('several.title') : t('along.title', { name: lineName });
  const seen =
    answer?.counts.slice(0, answer.steps.length).reduce((sum, count) => sum + count, 0) ?? 0;
  const status =
    problem === 'outside'
      ? t('problems.outside')
      : problem === 'failed'
        ? t('problems.failed')
        : isWorking || answer === null
          ? t('overview.working')
          : '';
  const brief =
    answer === null
      ? status
      : open.kind === 'several'
        ? t('several.brief', { share: share(seen) })
        : t('along.brief', { share: share(seen) });
  return (
    <section
      className={styles['card']}
      data-folded={fold.isFolded || undefined}
      aria-label={title}
      aria-busy={isWorking}
    >
      <CardHeader
        title={title}
        fold={fold}
        brief={brief}
        closeLabel={open.kind === 'several' ? t('several.close') : t('along.close')}
        onClose={overview.close}
      />
      {fold.isFolded ? null : (
        <>
          {open.kind === 'several' ? (
            <PlaceChoice {...props} open={open} answer={answer} />
          ) : (
            <AlongControls terrain={terrain} overview={overview} open={open} />
          )}
          {/* One line of room, so that the rows below stand still while it is worked out. */}
          <p className={`${styles['detail'] ?? ''} ${styles['status'] ?? ''}`} role="status">
            {status}
          </p>
          {rows.length > 0 && (
            <dl className={styles['legend']}>
              {rows.map(({ id, look, label, count }) => (
                <div key={id} className={styles['entry']}>
                  <dt>
                    <Swatch look={look} />
                    <span>{label}</span>
                  </dt>
                  <dd>{share(count)}</dd>
                </div>
              ))}
            </dl>
          )}
          {open.kind === 'along' && answer?.apartMm != null && answer.places > 1 && (
            <p className={styles['detail']}>
              {t('along.places', {
                count: answer.places,
                metres: metres(answer.apartMm),
              })}
            </p>
          )}
          {open.kind === 'several' && <p className={styles['detail']}>{t('several.own')}</p>}
          {answer !== null && (
            <p className={styles['detail']}>
              {t('overview.cells', { metres: metres(answer.cellMm, answer.cellMm < 1000 ? 1 : 0) })}
            </p>
          )}
          {answer !== null && <DataLine terrain={terrain} blockMode={blockMode} />}
          <div className={styles['fields']}>
            <HeightFields settings={tools.settings} hasEye={open.kind === 'along'} />
          </div>
          <StrengthSlider settings={api.settings} of="viewshed" />
          <Switch
            label={t('view.showHidden')}
            isSelected={showDeadGround}
            onChange={(isOn) => {
              tools.settings.change({ showDeadGround: isOn });
            }}
          />
        </>
      )}
    </section>
  );
}

/** The card of several places, or of a whole line; nothing while one place of a line is shown. */
export function OverviewCard(props: TerrainToolsProps) {
  const { map, terrain, api } = props;
  const [{ overview }] = useState(() => areasOf(map, terrain, api.settings));
  const state = useSyncExternalStore(overview.store.subscribe, overview.store.getState);
  const { open } = state;
  if (open === null || (open.kind === 'along' && !open.isWhole)) return null;
  return <Card {...props} state={state} open={open} />;
}
