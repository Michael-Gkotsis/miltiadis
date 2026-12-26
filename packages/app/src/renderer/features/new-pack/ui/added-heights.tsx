import { useEffect, useId, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import type { PackStore } from '@/entities/terrain-pack/index.ts';
import type { MapAdapter } from '@/shared/map-adapter/index.ts';
import { Button, Callout, CLOSE_GLYPH, IconButton } from '@/shared/ui/index.ts';
import type { TerrainClient } from '@/shared/worker-client/index.ts';
import { storedCellMm, type AddHeightsModel } from '../model/add-heights.ts';
import { outlineLayers, outlinesOf, showOutline } from '../model/outlines.ts';
import { AddHeightsDialog } from './add-heights-dialog.tsx';
import styles from './new-pack.module.css';
import { useWords } from './words.ts';

export interface AddedHeightsProps {
  /** The list shows; else only the outlines and the dialog do. */
  readonly isListed: boolean;
  readonly model: AddHeightsModel;
  readonly packs: PackStore;
  readonly terrain: Pick<TerrainClient, 'store'>;
  /** `null` while the map is loading. */
  readonly map: MapAdapter | null;
}

const hasHeights = (packs: PackStore): boolean =>
  (packs.store.getState().pack?.manifest.analysisGrid ?? null) !== null;

/** The way to add better heights, or back to it while it runs. Nothing for a pack that only shows a map. */
export function AddHeightsButton({ model, packs }: Pick<AddedHeightsProps, 'model' | 'packs'>) {
  const { t } = useTranslation('add-heights');
  const { adding, isOpen } = useSyncExternalStore(model.store.subscribe, model.store.getState);
  const isPossible = useSyncExternalStore(packs.store.subscribe, () => hasHeights(packs));
  if (!isPossible) return null;
  return (
    <Button onPress={model.show}>
      {adding === null || isOpen ? t('list.add') : t('status.show')}
    </Button>
  );
}

/**
 * The better heights that lie over the open pack, the way to take them away, their outlines on the
 * map and the dialog that adds some. Nothing for a pack that only shows a map.
 */
export function AddedHeights({ isListed, model, packs, terrain, map }: AddedHeightsProps) {
  const { t } = useTranslation('add-heights');
  const { cell } = useWords();
  const headingId = useId();
  const state = useSyncExternalStore(model.store.subscribe, model.store.getState);
  const { pack, patches } = useSyncExternalStore(packs.store.subscribe, packs.store.getState);

  useEffect(() => model.connect(), [model]);
  useEffect(() => {
    if (map === null) return undefined;
    const overlay = map.createGeoJsonOverlay('added-heights', 'analysis', outlineLayers);
    const draw = (now: ReturnType<TerrainClient['store']['getState']>): void => {
      // The outlines stay while the same pack is opened once more.
      if (now.status !== 'opening') overlay.setData(outlinesOf(now));
    };
    draw(terrain.store.getState());
    const stop = terrain.store.subscribe(draw);
    return () => {
      stop();
      overlay.remove();
    };
  }, [map, terrain]);

  if (pack === null || !hasHeights(packs)) return null;
  const { adding, isOpen } = state;
  const said =
    adding === null || isOpen
      ? null
      : {
          running: t('status.running'),
          added: t('status.added'),
          failed: t('status.failed'),
        }[adding.kind];
  const dialog = <AddHeightsDialog model={model} state={state} pack={pack} />;
  if (!isListed || (patches.length === 0 && !state.isRemoveFailed && said === null)) return dialog;
  return (
    <section className={styles['added']} aria-labelledby={headingId}>
      <h3 id={headingId} className={styles['heading']}>
        {t('list.title')}
      </h3>
      {patches.length > 0 && (
        <ul className={styles['files']} aria-labelledby={headingId}>
          {patches.map((patch) => {
            const { patchId, name, source } = patch;
            return (
              <li key={patchId} className={styles['addedRow']}>
                <Button
                  variant="ghost"
                  label={t('list.show', { name })}
                  onPress={() => {
                    if (map !== null) showOutline(map, terrain.store.getState(), patchId);
                  }}
                >
                  <span className={styles['fileText']}>
                    <span className={styles['fileName']}>{name}</span>
                    <span className={styles['muted']}>
                      {t('list.facts', {
                        cell: cell(storedCellMm(patch, pack.manifest)),
                        error: cell(source.verticalErrorMm ?? 0),
                      })}
                    </span>
                  </span>
                </Button>
                <IconButton
                  label={t('list.remove', { name })}
                  words=""
                  icon={CLOSE_GLYPH}
                  onPress={() => {
                    void model.takeAway(patchId);
                  }}
                />
              </li>
            );
          })}
        </ul>
      )}
      {state.isRemoveFailed && (
        <Callout tone="danger" role="alert">
          {t('list.removeFailed')}
        </Callout>
      )}
      {said !== null && (
        <p role="status" className={styles['muted']}>
          {said}
        </p>
      )}
      {dialog}
    </section>
  );
}
