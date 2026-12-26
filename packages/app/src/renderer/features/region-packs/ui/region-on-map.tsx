import type { Geodetic, ItemId } from '@miltiadis/domain';
import { useEffect, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { extentOnGround, type PackStore } from '@/entities/terrain-pack/index.ts';
import { formatMeasure } from '@/shared/lib/index.ts';
import type { MapAdapter } from '@/shared/map-adapter/index.ts';
import { Button, CLOSE_GLYPH, IconButton } from '@/shared/ui/index.ts';
import { outlineLayers, OUTLINES, outlinesOf, packAt } from '../lib/outlines.ts';
import type { Region } from '../model/region.ts';
import styles from './region-packs.module.css';

export interface RegionOnMapProps {
  readonly region: Region;
  readonly packs: PackStore;
  readonly map: MapAdapter;
  /** Whether a tap there is on bare ground: no tool has the pointer and nothing drawn lies under it. */
  readonly isBare: (at: Geodetic) => boolean;
  /** Opens a pack to work in. */
  readonly onWork: (item: ItemId) => void;
}

/** The outlines of the packs, and the card of the one that was tapped or chosen in the list. */
export function RegionOnMap({ region, packs, map, isBare, onWork }: RegionOnMapProps) {
  const { t, i18n } = useTranslation('region-packs');
  const { rows, chosen } = useSyncExternalStore(region.store.subscribe, region.store.getState);
  const working = useSyncExternalStore(
    packs.store.subscribe,
    () => packs.store.getState().pack?.item,
  );

  useEffect(() => {
    const overlay = map.createGeoJsonOverlay(OUTLINES, 'analysis', outlineLayers);
    let drawn: readonly unknown[] = [];
    const draw = (): void => {
      const now = region.store.getState();
      const { pack, beside } = packs.store.getState();
      const from = [now.rows, now.hidden, pack, beside];
      if (from.every((each, i) => each === drawn[i])) return;
      drawn = from;
      overlay.setData(outlinesOf(now, { pack, beside }));
    };
    draw();
    const stops = [region.store.subscribe(draw), packs.store.subscribe(draw)];
    return () => {
      for (const stop of stops) stop();
      overlay.remove();
    };
  }, [map, packs, region]);

  useEffect(
    () =>
      map.pointer.onGesture((gesture) => {
        if (gesture.type !== 'tap' || !isBare(gesture.at)) return;
        region.choose(packAt(region.store.getState(), packs.store.getState(), gesture.at));
      }),
    [map, packs, region, isBare],
  );

  const row = rows.find(({ item }) => item === chosen);
  if (row === undefined) return null;
  const { item, name, extent, finestCellMm, utmZone } = row;
  const ground = extentOnGround(extent);
  const number = (value: number, digits = 0): string => formatMeasure(i18n.language, value, digits);
  const facts = [
    ground !== null && {
      label: t('card.area'),
      value: t('card.size', {
        width: number(ground.widthM / 1000),
        height: number(ground.heightM / 1000),
      }),
    },
    finestCellMm !== null && {
      label: t('card.heights'),
      value: t('card.every', { metres: number(finestCellMm / 1000, 1) }),
    },
    utmZone !== null && { label: t('card.zone'), value: t('card.utm', { zone: utmZone }) },
  ].filter((fact) => fact !== false);
  return (
    <section className={styles['card']} aria-label={name}>
      <header className={styles['header']}>
        <h2 className={styles['title']}>{name}</h2>
        <IconButton
          label={t('card.close')}
          words=""
          icon={CLOSE_GLYPH}
          onPress={() => {
            region.choose(null);
          }}
        />
      </header>
      <dl className={styles['facts']}>
        {facts.map(({ label, value }) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <div className={styles['buttons']}>
        {item !== working && (
          <Button
            variant="primary"
            onPress={() => {
              region.choose(null);
              onWork(item);
            }}
          >
            {t('card.work')}
          </Button>
        )}
        <Button
          onPress={() => {
            map.camera.fitBox({
              west: extent.minLonE7 / 1e7,
              east: extent.maxLonE7 / 1e7,
              south: extent.minLatE7 / 1e7,
              north: extent.maxLatE7 / 1e7,
            });
          }}
        >
          {t('card.zoom')}
        </Button>
      </div>
    </section>
  );
}
