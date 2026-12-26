import { REFERENCE_SYSTEMS } from '@miltiadis/domain';
import { useCallback, useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { LayerTiles, layersOf } from '@/features/toggle-layers/index.ts';
import { mapSettingsOf } from '@/shared/config/index.ts';
import { formatMeasure, systemName, useCommandOf, useRelief } from '@/shared/lib/index.ts';
import { CardRow, CardSection, CardTile, Select } from '@/shared/ui/index.ts';
import { GLYPHS } from '../glyphs.tsx';
import styles from './cards.module.css';
import type { MapCardProps } from './map-props.ts';
import { usePanelRow } from './use-panel-row.ts';

/** How the map is looked at: raised or flat, its layers, the kept views, and how places are said. */
export function ViewCard({ map, packs, api }: MapCardProps) {
  const { t, i18n } = useTranslation('top-bar');
  const { t: tm } = useTranslation('map-canvas');
  const commandOf = useCommandOf();
  const panelRow = usePanelRow(api);
  const { isRaised, times, canRaise } = useRelief(map);
  const hasImagery = useSyncExternalStore(
    packs.store.subscribe,
    () =>
      packs.store.getState().pack?.manifest.layers.some(({ key }) => key === 'imagery') === true,
  );
  const [settings] = useState(() => mapSettingsOf(api.settings));
  const { system } = useSyncExternalStore(settings.store.subscribe, settings.store.getState);
  const followView = useCallback(
    (onChange: () => void) => map?.onMoveEnd(onChange) ?? (() => undefined),
    [map],
  );
  const tiltDeg = useSyncExternalStore(followView, () =>
    Math.round(map?.camera.view().pitchDeg ?? 0),
  );
  return (
    <>
      <CardSection title={t('view.map')} as="tiles">
        <CardTile
          {...commandOf('relief')}
          label={tm('controls.relief')}
          hint={canRaise ? tm('controls.reliefHint') : tm('controls.noHeights')}
          icon={<span className={styles['word']} data-word={tm('controls.reliefWord')} />}
          isSelected={isRaised}
          isDisabled={!canRaise}
          staysOpen
        />
        <CardTile
          {...commandOf('heights')}
          label={tm('controls.times', { times: times ?? 1 })}
          hint={isRaised ? tm('controls.timesHint') : tm('said.flatFirst')}
          icon={GLYPHS.heights}
          isDisabled={!isRaised}
          staysOpen
        />
        <CardTile
          {...commandOf('tilt')}
          label={tm('controls.tilt', { degrees: formatMeasure(i18n.language, tiltDeg) })}
          icon={GLYPHS.tilt}
          isSelected={tiltDeg > 0}
          staysOpen
        />
        <CardTile {...commandOf('wholeMap')} label={tm('controls.wholeMap')} icon={GLYPHS.whole} />
      </CardSection>
      <CardSection title={t('view.layers')} as="tiles">
        <LayerTiles layers={layersOf(api.settings)} system={system} hasImagery={hasImagery} />
      </CardSection>
      <CardSection>
        <CardRow {...panelRow('layers')} icon={GLYPHS.layers} label={t('view.allLayers')} />
        <CardRow {...commandOf('keepView')} icon={GLYPHS.keepView} label={t('view.keep')} />
        <CardRow {...panelRow('views')} icon={GLYPHS.views} label={t('view.kept')} />
      </CardSection>
      <CardSection title={t('view.places')}>
        <Reference settings={settings} locale={i18n.language} />
      </CardSection>
    </>
  );
}

interface ReferenceProps {
  readonly settings: ReturnType<typeof mapSettingsOf>;
  readonly locale: string;
}

/** The two choices of the status bar, which also says what each is for. */
function Reference({ settings, locale }: ReferenceProps) {
  const { t } = useTranslation('status-bar');
  const { system, bearing } = useSyncExternalStore(
    settings.store.subscribe,
    settings.store.getState,
  );
  const grid =
    REFERENCE_SYSTEMS[system].datum === 'wgs84'
      ? t('bearings.grid')
      : t('bearings.namedGrid', { system: systemName(system, locale) });
  return (
    <div className={styles['pair']}>
      <Select
        label={t('systems.label')}
        value={system}
        onChange={settings.setSystem}
        options={[
          { value: 'wgs84-mgrs', label: t('systems.wgs84.name') },
          { value: 'ed50-mgrs', label: t('systems.ed50.name') },
          { value: 'ggrs87-tm87', label: t('systems.tm87.name') },
        ]}
      />
      <Select
        label={t('bearings.label')}
        value={bearing}
        onChange={settings.setBearing}
        options={[
          { value: 'grid', label: grid },
          { value: 'true', label: t('bearings.true') },
          { value: 'magnetic', label: t('bearings.magnetic') },
        ]}
      />
    </div>
  );
}
