import type { LayerSectionId } from '@miltiadis/domain';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import type { PackStore } from '@/entities/terrain-pack/index.ts';
import {
  createLayerStore,
  followStrengths,
  ImageryStrength,
  LAYER_SECTIONS,
  LayerSwitch,
  ObjectsSwitch,
  useLayerCommands,
  useObjectsIn3d,
} from '@/features/toggle-layers/index.ts';
import { SheetsPart, type MapSheets, type Placing } from '@/features/map-sheets/index.ts';
import { SlopeSwitch } from '@/features/terrain-tools/index.ts';
import { mapSettingsOf } from '@/shared/config/index.ts';
import type { Api } from '@/shared/api/index.ts';
import type { MapAdapter } from '@/shared/map-adapter/index.ts';
import { FoldGroup, Switch } from '@/shared/ui/index.ts';
import type { TerrainClient } from '@/shared/worker-client/index.ts';
import type { PanelStore } from '../model/panel-store.ts';
import styles from './side-panel.module.css';

interface LayersPartProps {
  readonly map: MapAdapter | null;
  readonly packs: PackStore;
  readonly terrain: TerrainClient;
  readonly api: Pick<Api, 'settings' | 'export'>;
  readonly sheets: MapSheets;
  readonly placing: Placing;
  readonly panels: PanelStore;
  readonly folded: readonly string[];
  /** Closed it still puts the choice on the map, and shows nothing. */
  readonly isOpen: boolean;
}

/** From the ground up to what is drawn over it; the slopes stand before the drawings. */
const BEFORE_SLOPES: readonly LayerSectionId[] = ['ground', 'ways', 'names'];

/** The switches of the map's layers, in sections that fold and are hidden as one. */
export function LayersPart(props: LayersPartProps) {
  const { map, packs, terrain, api, panels, folded, isOpen } = props;
  const { sheets, placing } = props;
  const { t } = useTranslation('side-panel');
  const [layers] = useState(() => createLayerStore(api.settings));
  const { hiddenSections, ...choice } = useSyncExternalStore(
    layers.store.subscribe,
    layers.store.getState,
  );
  const { pack } = useSyncExternalStore(packs.store.subscribe, packs.store.getState);
  const [settings] = useState(() => mapSettingsOf(api.settings));
  const { system } = useSyncExternalStore(settings.store.subscribe, settings.store.getState);
  const hasImagery = pack?.manifest.layers.some((layer) => layer.key === 'imagery') === true;

  useLayerCommands({ layers, system, hasImagery });
  // At each opening: `hasImagery` alone stays the same from one pack with a photo to the next.
  useEffect(() => {
    layers.setHasPhoto(hasImagery);
  }, [layers, pack, hasImagery]);
  useEffect(() => (map === null ? undefined : layers.follow(map)), [map, layers]);
  useEffect(
    () => (map === null ? undefined : followStrengths(map, api.settings)),
    [map, api.settings],
  );

  useObjectsIn3d(map, api.settings);

  const names = {
    ground: t('section.ground'),
    ways: t('section.ways'),
    names: t('section.names'),
    drawings: t('section.drawings'),
  };
  /** The folds of the layers, apart from those of the drawings, which are ids. */
  const fold = (section: LayerSectionId | 'slopes' | 'sheets') => ({
    isFolded: folded.includes(`layers.${section}`),
    onToggle: () => {
      panels.toggleFold(`layers.${section}`);
    },
  });
  const sectionOf = (section: LayerSectionId) => {
    const name = names[section];
    const isHidden = hiddenSections.includes(section);
    const shown = LAYER_SECTIONS[section].filter((group) => group !== 'imagery' || hasImagery);
    const on = isHidden ? 0 : shown.filter((group) => choice.visible?.[group] !== false).length;
    return (
      <FoldGroup
        key={section}
        label={name}
        detail={t('section.count', { on, all: shown.length })}
        {...fold(section)}
        actions={
          <Switch
            isLabelHidden
            label={t('section.show', { name })}
            isSelected={!isHidden}
            onChange={(isOn) => {
              layers.setSection(section, isOn);
            }}
          />
        }
      >
        {shown.map((group) => (
          <div key={group} className={styles['row']}>
            <LayerSwitch layers={layers} group={group} system={system} />
            {group === 'buildings' && map !== null && (
              <ObjectsSwitch map={map} packs={packs} settings={api.settings} />
            )}
            {group === 'imagery' && <ImageryStrength settings={api.settings} />}
          </div>
        ))}
      </FoldGroup>
    );
  };
  // The window that places a sheet stays open when the panel closes.
  const sheetsPart = (
    <SheetsPart
      sheets={sheets}
      placing={placing}
      packs={packs}
      map={map}
      isOpen={isOpen}
      saves={api.export}
      {...fold('sheets')}
    />
  );
  if (!isOpen) return sheetsPart;
  return (
    <>
      {sheetsPart}
      {BEFORE_SLOPES.map(sectionOf)}
      {map !== null && (
        <FoldGroup label={t('section.slopes')} {...fold('slopes')}>
          <div className={styles['row']}>
            <SlopeSwitch map={map} terrain={terrain} api={api} />
          </div>
        </FoldGroup>
      )}
      {sectionOf('drawings')}
    </>
  );
}
