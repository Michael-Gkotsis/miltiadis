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
} from '@/features/toggle-layers/index.ts';
import { SlopeSwitch } from '@/features/terrain-tools/index.ts';
import { mapSettingsOf } from '@/shared/config/index.ts';
import type { Api } from '@/shared/api/index.ts';
import type { MapAdapter } from '@/shared/map-adapter/index.ts';
import { EyeGlyph, FoldGroup, IconButton } from '@/shared/ui/index.ts';
import type { TerrainClient } from '@/shared/worker-client/index.ts';
import type { PanelStore } from '../model/panel-store.ts';
import styles from './side-panel.module.css';

interface LayersPartProps {
  readonly map: MapAdapter | null;
  readonly packs: PackStore;
  readonly terrain: TerrainClient;
  readonly api: Pick<Api, 'settings'>;
  readonly panels: PanelStore;
  readonly folded: readonly string[];
}

/** From the ground up to what is drawn over it; the slopes stand before the drawings. */
const BEFORE_SLOPES: readonly LayerSectionId[] = ['ground', 'ways', 'names'];

/** The switches of the map's layers, in sections that fold and are hidden as one. */
export function LayersPart({ map, packs, terrain, api, panels, folded }: LayersPartProps) {
  const { t } = useTranslation('side-panel');
  const [layers] = useState(() => createLayerStore(api.settings));
  const { hiddenSections } = useSyncExternalStore(layers.store.subscribe, layers.store.getState);
  const { pack } = useSyncExternalStore(packs.store.subscribe, packs.store.getState);
  const [settings] = useState(() => mapSettingsOf(api.settings));
  const { system } = useSyncExternalStore(settings.store.subscribe, settings.store.getState);
  const hasImagery = pack?.manifest.layers.some((layer) => layer.key === 'imagery') === true;

  useEffect(() => (map === null ? undefined : layers.follow(map)), [map, layers]);
  useEffect(
    () => (map === null ? undefined : followStrengths(map, api.settings)),
    [map, api.settings],
  );

  const names = {
    ground: t('section.ground'),
    ways: t('section.ways'),
    names: t('section.names'),
    drawings: t('section.drawings'),
  };
  /** The folds of the layers, apart from those of the drawings, which are ids. */
  const fold = (section: LayerSectionId | 'slopes') => ({
    isFolded: folded.includes(`layers.${section}`),
    onToggle: () => {
      panels.toggleFold(`layers.${section}`);
    },
  });
  const sectionOf = (section: LayerSectionId) => {
    const name = names[section];
    const isHidden = hiddenSections.includes(section);
    return (
      <FoldGroup
        key={section}
        label={name}
        {...(isHidden ? { detail: t('section.hidden') } : {})}
        {...fold(section)}
        actions={
          <IconButton
            label={isHidden ? t('section.show', { name }) : t('section.hide', { name })}
            words=""
            icon={<EyeGlyph isCrossed={isHidden} />}
            onPress={() => {
              layers.setSection(section, isHidden);
            }}
          />
        }
      >
        {LAYER_SECTIONS[section]
          .filter((group) => group !== 'imagery' || hasImagery)
          .map((group) => (
            <div key={group} className={styles['row']}>
              <LayerSwitch layers={layers} group={group} system={system} />
              {group === 'imagery' && <ImageryStrength settings={api.settings} />}
            </div>
          ))}
      </FoldGroup>
    );
  };
  return (
    <>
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
