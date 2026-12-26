/**
 * What can be seen from a place: the legend with the share of each class, and what it reckons with
 * (M2 plan 8; mock-up "Terrain analysis and routes").
 *
 * @remarks
 * Owns: the words and figures of a viewshed.
 * Does not own: the raster on the map (`../model/terrain-tools.ts`).
 * Runs in: Electron renderer.
 */
import { useEffect, useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { hasEstimates } from '@/entities/terrain-pack/index.ts';
import { GuideLink } from '@/shared/guide-door/index.ts';
import { formatMeasure } from '@/shared/lib/index.ts';
import { Button, NumberField, ProgressBar, Switch } from '@/shared/ui/index.ts';
import { VIEW_SWATCHES } from '../lib/looks.ts';
import { placeNames } from '../lib/names.ts';
import { VIEW_ROWS, viewLabels } from '../model/analysis-words.ts';
import { cellsOf } from '../model/answers.ts';
import { areasOf } from '../model/areas.ts';
import { terrainToolsOf, type TerrainTools } from '../model/terrain-tools.ts';
import { AlongControls, useLineName } from './along-controls.tsx';
import { BlockSwitch } from './block-switch.tsx';
import { CardHeader } from './card-header.tsx';
import { EdgeNotice } from './edge-notice.tsx';
import { DataLine } from './data-line.tsx';
import { HeightFields } from './height-fields.tsx';
import { KeptMenu } from './kept-menu.tsx';
import { KeptNames } from './kept-names.tsx';
import { StrengthSlider } from './strength-slider.tsx';
import { Swatch } from './swatch.tsx';
import styles from './terrain-tools.module.css';
import type { AnswerCardProps } from './tool-props.ts';
import { useFold } from './use-fold.ts';
import { useNames } from './use-names.ts';

/** The longest range that the terrain service takes, in metres. */
const MAX_RADIUS_M = 30_000;

/** A short run shows no progress, which would only flicker. */
const PROGRESS_AFTER_MS = 400;
const PROGRESS_EVERY_MS = 200;

/** How far a long run is, and the button that stops it. */
function ViewProgress({ tools }: { readonly tools: TerrainTools }) {
  const { t } = useTranslation('terrain-tools');
  const [part, setPart] = useState<number | null>(null);
  useEffect(() => {
    let timer = window.setTimeout(read, PROGRESS_AFTER_MS);
    let isOver = false;
    async function read(): Promise<void> {
      const now = await tools.viewProgress();
      if (isOver) return;
      setPart(now);
      timer = window.setTimeout(read, PROGRESS_EVERY_MS);
    }
    return () => {
      isOver = true;
      window.clearTimeout(timer);
    };
  }, [tools]);
  if (part === null) return null;
  return (
    <div className={styles['progress']}>
      <ProgressBar label={t('view.progress')} value={Math.round(part * 100)} />
      <Button variant="ghost" onPress={tools.stopView}>
        {t('view.stop')}
      </Button>
    </div>
  );
}

export function ViewCard({ map, terrain, api, wayOn }: AnswerCardProps) {
  const { t, i18n } = useTranslation('terrain-tools');
  const { t: guide } = useTranslation('guide');
  const [tools] = useState(() => terrainToolsOf(map, terrain, api.settings));
  const state = useSyncExternalStore(tools.store.subscribe, tools.store.getState);
  const { tool, places, view, viewProblem, openView, naming } = state;
  const [{ overview }] = useState(() => areasOf(map, terrain, api.settings));
  const { open } = useSyncExternalStore(overview.store.subscribe, overview.store.getState);
  const along = open?.kind === 'along' && !open.isWhole ? open : null;
  const lineName = useLineName(terrain, along?.line ?? null);
  const kept = state.kept.find(({ id }) => id === openView);
  const words = useNames();
  const { radiusM, showDeadGround, blockMode } = useSyncExternalStore(
    tools.settings.store.subscribe,
    tools.settings.store.getState,
  );
  const pack = useSyncExternalStore(terrain.store.subscribe, terrain.store.getState);
  const isInUse = tool === 'view';
  const isShown = isInUse || places.observer !== null;
  const fold = useFold(map, 'view', isShown, isInUse ? tool : openView);
  if (!isShown) return null;
  const locale = i18n.language;
  const counts = view?.counts;
  const all = counts === undefined ? 0 : cellsOf(counts);
  const share = (part: number): string =>
    all === 0 ? '' : t('share', { percent: formatMeasure(locale, (100 * part) / all, 1) });
  const isEstimate = blockMode !== 'bare' && pack.status === 'ready' && hasEstimates(pack.manifest);
  const labels = viewLabels(t);
  const meanings = {
    seen: t('view.meaning.seen'),
    marginal: t('view.meaning.marginal'),
    hidden: isEstimate ? t('view.meaning.hiddenByGround') : t('view.meaning.hidden'),
    probablyHidden: t('view.meaning.probablyHidden'),
    unknown: t('view.meaning.unknown'),
  };
  const rows = VIEW_ROWS.filter((id) => id !== 'probablyHidden' || isEstimate).map((id) => ({
    id,
    label: labels[id],
    meaning: meanings[id],
    count: counts?.[id] ?? 0,
  }));
  const status =
    viewProblem === 'outside'
      ? t('problems.outside')
      : viewProblem === 'failed'
        ? t('problems.failed')
        : viewProblem === 'memory'
          ? t('problems.memory')
          : view === null
            ? t('view.start')
            : view.isStopped
              ? t('view.stopped')
              : view.tookMs === null
                ? t('view.preview')
                : [
                    view.isCached
                      ? t('view.cached')
                      : t('view.took', { ms: formatMeasure(locale, view.tookMs) }),
                    t('view.cells', {
                      metres: formatMeasure(locale, view.cellMm / 1000, view.cellMm < 1000 ? 1 : 0),
                    }),
                    t('view.workers', { count: view.workers }),
                    view.kernels === 'wasm' ? t('view.wasm') : t('view.ts'),
                  ].join(' · ');
  const title = along === null ? t('view.title') : t('along.title', { name: lineName });
  const unfinished = view?.isStopped === true || view?.tookMs === null ? ` · ${status}` : '';
  const heldText =
    places.held === 'observer' ? t('line.held', { end: placeNames(kept, words).a }) : null;
  return (
    <section className={styles['card']} data-folded={fold.isFolded || undefined} aria-label={title}>
      <CardHeader
        title={title}
        fold={fold}
        brief={
          heldText ??
          (all === 0
            ? status
            : `${t('view.brief', { seen: share(counts?.seen ?? 0) })}${unfinished}`)
        }
        closeLabel={kept === undefined ? t('view.close') : t('kept.close')}
        doesClear={kept === undefined}
        onClose={() => {
          if (along === null) tools.clearView();
          else overview.close();
          if (isInUse) tools.choose(null);
        }}
      >
        {kept === undefined && view !== null && along === null && (
          <Button
            variant="primary"
            onPress={() => {
              tools.keep('view');
            }}
          >
            {t('kept.keep')}
          </Button>
        )}
        {kept !== undefined && <KeptMenu kept={kept} tools={tools} onSeveral={overview.openAll} />}
      </CardHeader>
      {fold.isFolded ? null : (
        <>
          {along !== null && <AlongControls terrain={terrain} overview={overview} open={along} />}
          {kept !== undefined && (
            <KeptNames
              key={`${String(kept.id)} ${String(naming)}`}
              kept={kept}
              tools={tools}
              isNaming={naming > 0}
            />
          )}
          {heldText !== null && <p className={styles['detail']}>{heldText}</p>}
          <p className={styles['detail']} role="status">
            {status}
          </p>
          {viewProblem === 'outside' && places.observer !== null && wayOn([places.observer])}
          {view !== null && places.observer !== null && (
            <EdgeNotice
              terrain={terrain}
              places={[places.observer]}
              radiusM={radiusM}
              wayOn={wayOn}
            />
          )}
          {view?.tookMs === null && !view.isStopped && tool !== null && (
            <ViewProgress tools={tools} />
          )}
          {view !== null && (
            <dl className={styles['legend']}>
              {rows.map(({ id, label, meaning, count }) =>
                id === 'unknown' && count === 0 ? null : (
                  <div key={id} className={styles['entry']}>
                    <dt>
                      <Swatch look={VIEW_SWATCHES[id]} />
                      <span>
                        {label}
                        <span className={styles['meaning']}>{meaning}</span>
                      </span>
                    </dt>
                    <dd>{share(count)}</dd>
                  </div>
                ),
              )}
            </dl>
          )}
          {view?.isInside === true && <p className={styles['detail']}>{t('view.inside')}</p>}
          {view !== null && <DataLine terrain={terrain} blockMode={blockMode} />}
          <div className={styles['fields']}>
            <HeightFields settings={tools.settings} />
            <NumberField
              label={t('fields.range')}
              value={radiusM}
              min={1}
              max={MAX_RADIUS_M}
              error={t('fields.rangeError', { metres: formatMeasure(locale, MAX_RADIUS_M) })}
              onChange={(metres) => {
                tools.settings.change({ radiusM: Math.round(metres) });
              }}
            />
          </div>
          <BlockSwitch
            terrain={terrain}
            settings={tools.settings}
            isOfArea
            doesWarn={view !== null}
          />
          <StrengthSlider settings={api.settings} of="viewshed" />
          {/* In one row, so that the link does not make the card taller. */}
          <div className={styles['foot']}>
            <Switch
              label={t('view.showHidden')}
              isSelected={showDeadGround}
              onChange={(isOn) => {
                tools.settings.change({ showDeadGround: isOn });
              }}
            />
            <GuideLink to="view">{guide('links.guide')}</GuideLink>
          </div>
          {view !== null && along === null && (
            <Button
              variant="ghost"
              onPress={() => {
                tools.keep('view');
                overview.openAll();
              }}
            >
              {t('view.several')}
            </Button>
          )}
        </>
      )}
    </section>
  );
}
