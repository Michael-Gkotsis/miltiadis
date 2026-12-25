import { useEffect, useId, useMemo, useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { isOnPack, type PackStore } from '@/entities/terrain-pack/index.ts';
import { MeasureList } from '@/features/measure/index.ts';
import {
  AddedHeights,
  AddHeightsButton,
  createAddHeights,
  createNewPack,
  NewPack,
  SmallerCopyButton,
  type AddHeightsDeps,
  type NewPackDeps,
} from '@/features/new-pack/index.ts';
import { OpenPack, openPackOf, type OpenPackProps } from '@/features/open-pack/index.ts';
import {
  createLayerStore,
  followStrengths,
  ImageryStrength,
  LayerSwitch,
  type SwitchedGroup,
} from '@/features/toggle-layers/index.ts';
import {
  DrawnFigures,
  KeptList,
  SlopeSwitch,
  useHasKept,
  type TerrainToolsProps,
} from '@/features/terrain-tools/index.ts';
import type { Api } from '@/shared/api/index.ts';
import { mapSettingsOf } from '@/shared/config/index.ts';
import { useGuideOffers } from '@/shared/guide-door/index.ts';
import type { MapAdapter } from '@/shared/map-adapter/index.ts';
import type { TerrainClient } from '@/shared/worker-client/index.ts';
import styles from './layers-panel.module.css';

export interface LayersPanelProps {
  /** `null` while the map is loading. */
  readonly map: MapAdapter | null;
  readonly packs: PackStore;
  readonly terrain: TerrainClient;
  readonly api: Pick<Api, 'settings'> &
    OpenPackProps['api'] &
    NewPackDeps['api'] &
    AddHeightsDeps['api'];
}

const now = (): number => performance.now();

/** The rows of "Base terrain", from the mock-up's order. */
const BASE: readonly SwitchedGroup[] = [
  'hillshade',
  'contours',
  'landcover',
  'roads',
  'water',
  'buildings',
  'labels',
  'mgrs-grid',
];

/** The rows of "Overlays": what is drawn over the terrain. */
const OVERLAYS: readonly SwitchedGroup[] = ['measure', 'range-rings'];

/** What was drawn and kept on the map, as one list. */
function Drawn({ packs, ...props }: TerrainToolsProps & Pick<LayersPanelProps, 'packs'>) {
  const { pack } = useSyncExternalStore(packs.store.subscribe, packs.store.getState);
  const hasKept = useHasKept(props);
  return (
    <>
      <KeptList {...props} />
      <MeasureList
        map={props.map}
        api={props.api}
        isAmongOthers={hasKept}
        isOnMap={(at) => pack === null || isOnPack(pack.manifest, at)}
        tells={(ground) => <DrawnFigures {...props} drawing={ground} />}
      />
    </>
  );
}

/** The layers of the map, what was measured on it and the terrain pack they come from. */
export function LayersPanel({ map, packs, terrain, api }: LayersPanelProps) {
  const { t } = useTranslation('layers-panel');
  const titleId = useId();
  const [layers] = useState(() => createLayerStore(api.settings));
  const { pack } = useSyncExternalStore(packs.store.subscribe, packs.store.getState);
  const [settings] = useState(() => mapSettingsOf(api.settings));
  const { system } = useSyncExternalStore(settings.store.subscribe, settings.store.getState);
  const [newPack] = useState(() => createNewPack({ api, now }));
  const [addHeights] = useState(() => createAddHeights({ api, packs }));
  const isMakingPack = useSyncExternalStore(
    newPack.store.subscribe,
    () => newPack.store.getState().isOpen,
  );
  const isAddingHeights = useSyncExternalStore(
    addHeights.store.subscribe,
    () => addHeights.store.getState().isOpen,
  );
  const [leaveNewPack] = useState(() => () => {
    // Asked now, not when this was drawn: a drop can come right after the dialog appeared.
    if (newPack.store.getState().isOpen) newPack.hide();
  });
  const canAddHeights = (pack?.manifest.analysisGrid ?? null) !== null;
  const offers = useMemo(
    () => ({
      'open-pack': { run: openPackOf(api, packs).show },
      'new-pack': { run: newPack.show },
      'better-heights': { run: canAddHeights ? addHeights.show : null },
    }),
    [api, packs, newPack, addHeights, canAddHeights],
  );
  useGuideOffers(offers);
  const hasImagery = pack?.manifest.layers.some((layer) => layer.key === 'imagery') === true;

  // At each opening: `hasImagery` alone stays the same from one pack with a photo to the next.
  useEffect(() => {
    layers.setHasPhoto(hasImagery);
  }, [layers, pack, hasImagery]);
  useEffect(() => (map === null ? undefined : layers.follow(map)), [map, layers]);
  useEffect(
    () => (map === null ? undefined : followStrengths(map, api.settings)),
    [map, api.settings],
  );

  return (
    <section className={styles['panel']} aria-labelledby={titleId}>
      <header className={styles['header']}>
        <svg className={styles['glyph']} viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 3l9 5-9 5-9-5z" />
          <path d="M3 13l9 5 9-5" />
        </svg>
        <h2 id={titleId} className={styles['title']}>
          {t('title')}
        </h2>
      </header>
      <div className={styles['groups']}>
        <h3 className={styles['caption']}>{t('baseTerrain')}</h3>
        {BASE.map((group) => (
          <div key={group} className={styles['row']}>
            <LayerSwitch layers={layers} group={group} system={system} />
          </div>
        ))}
        {hasImagery && (
          <>
            <h3 className={styles['caption']}>{t('imagery')}</h3>
            <div className={styles['row']}>
              <LayerSwitch layers={layers} group="imagery" system={system} />
              <ImageryStrength settings={api.settings} />
            </div>
          </>
        )}
        {map !== null && (
          <>
            <h3 className={styles['caption']}>{t('analysis')}</h3>
            <div className={styles['row']}>
              <SlopeSwitch map={map} terrain={terrain} api={api} />
            </div>
          </>
        )}
        <h3 className={styles['caption']}>{t('overlays')}</h3>
        {OVERLAYS.map((group) => (
          <div key={group} className={styles['row']}>
            <LayerSwitch layers={layers} group={group} system={system} />
          </div>
        ))}
        {map !== null && <Drawn packs={packs} map={map} terrain={terrain} api={api} />}
      </div>
      <div className={styles['pack']}>
        <NewPack
          model={newPack}
          now={now}
          onOpenPack={(item) => {
            void openPackOf(api, packs).open(item);
          }}
        />
        <OpenPack
          api={api}
          packs={packs}
          onNewPack={newPack.show}
          onMapFiles={isAddingHeights ? addHeights.takeDropped : newPack.takeDropped}
          isMakingPack={isMakingPack || isAddingHeights}
          onFinishedPack={isAddingHeights ? null : leaveNewPack}
          actions={
            <>
              <AddHeightsButton model={addHeights} packs={packs} />
              <SmallerCopyButton model={newPack} packs={packs} />
            </>
          }
        />
        <AddedHeights model={addHeights} packs={packs} terrain={terrain} map={map} />
      </div>
    </section>
  );
}
