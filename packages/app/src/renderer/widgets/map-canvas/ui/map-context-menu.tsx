/**
 * The menu of a place on the map: a right click, a long press or the context-menu key (M1 plan 8).
 *
 * @remarks
 * Owns: the items of the place, what each does with the place it was opened at, why "copy" cannot be
 * used there, and the short notice of what was copied.
 * Does not own: the items of a drawn line and a measurement, which stand first (`features/terrain-tools`,
 * `features/measure`), telling the
 * gesture apart (`shared/lib`), the look of the menu (`shared/ui`), the
 * text of a reference (`shared/lib`) or the clipboard (main, over `shared/api`).
 * Runs in: Electron renderer.
 */
import { type Geodetic } from '@miltiadis/domain';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { measureSessionOf, useMeasureMenu } from '@/features/measure/index.ts';
import { terrainToolsOf, useTerrainMenu } from '@/features/terrain-tools/index.ts';
import type { Api } from '@/shared/api/index.ts';
import { mapSettingsOf } from '@/shared/config/index.ts';
import { degreesText, positionCopyText, positionText, systemName } from '@/shared/lib/index.ts';
import type { MapAdapter } from '@/shared/map-adapter/index.ts';
import type { TerrainClient } from '@/shared/worker-client/index.ts';
import { ContextMenu } from '@/shared/ui/index.ts';
import styles from './map-context-menu.module.css';

/** How long the notice of a copy stays: long enough to read a reference back. */
const NOTICE_MS = 5000;

interface Place {
  readonly x: number;
  readonly y: number;
  readonly pointer: string;
  readonly at: Geodetic;
}

interface Notice {
  readonly text: string;
  readonly middlePx: number;
}

interface MapContextMenuProps {
  readonly map: MapAdapter;
  readonly api: Api;
  readonly terrain: TerrainClient;
}

export function MapContextMenu({ map, api, terrain }: MapContextMenuProps) {
  const { t, i18n } = useTranslation('map-canvas');
  const [settings] = useState(() => mapSettingsOf(api.settings));
  const { system, digits } = useSyncExternalStore(
    settings.store.subscribe,
    settings.store.getState,
  );
  const [place, setPlace] = useState<Place | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  /** Over the middle of the map, wherever the panels beside it leave it now. */
  const say = (text: string): void => {
    const { left, width } = map.getBox();
    setNotice({ text, middlePx: left + width / 2 });
  };

  useEffect(() => {
    if (notice === null) return undefined;
    const timer = window.setTimeout(() => {
      setNotice(null);
    }, NOTICE_MS);
    return () => {
      window.clearTimeout(timer);
    };
  }, [notice]);

  useEffect(
    () =>
      map.pointer.onGesture((gesture) => {
        if (gesture.type !== 'longPress') return;
        const { x, y, pointer, at } = gesture;
        setPlace({ x, y, pointer, at });
      }),
    [map],
  );

  const session = measureSessionOf(map, api.settings);
  const measuring = useMeasureMenu(session, place?.at ?? null, (ids) => {
    session.showOnly(ids);
    terrainToolsOf(map, terrain, api.settings).showOnly(ids === null ? null : []);
  });
  // On a point that was drawn, what looks from here starts exactly there.
  const from = place === null ? null : (session.under(place.at)?.at ?? place.at);
  const way = place === null ? null : session.wayUnder(place.at);
  const looking = useTerrainMenu({ map, terrain, api }, from, way, say);
  const name = systemName(system, i18n.language);

  const copy = async (text: string | null): Promise<void> => {
    if (text === null) return; // the item is disabled where there is nothing to copy
    // Emptied first, so that the same reference copied again is said again.
    setNotice(null);
    const written = await api.clipboard.writeText(text);
    if (!written.ok) say(t('menu.copyFailed'));
    else say(t('menu.copied', { text }));
  };

  /** "Copy" in the words of the system, disabled with the reason where it has no reference. */
  const copyItem = (at: Geodetic) => {
    const labels = {
      'wgs84-mgrs': t('menu.copy'),
      'ed50-mgrs': t('menu.copyEd50'),
      'ggrs87-tm87': t('menu.copyTm87'),
    };
    const item = {
      id: 'copy',
      label: labels[system],
      onAction: () => void copy(positionCopyText(system, at, digits)),
    };
    const shown = positionText(system, at, digits);
    if (shown.text !== null) return item;
    const reason = shown.isOutsideArea
      ? t('menu.outsideArea', { system: name })
      : t('menu.noReference');
    return { ...item, description: reason, isDisabled: true };
  };

  const items =
    place === null
      ? []
      : [
          ...looking.ofLine,
          ...measuring.ofDrawing,
          copyItem(place.at),
          {
            id: 'copy-degrees',
            label: t('menu.copyDegrees'),
            description: t('menu.onWgs84', { position: degreesText(place.at) }),
            onAction: () => void copy(degreesText(place.at)),
          },
          ...looking.ofPlace,
          {
            id: 'measure',
            label: t('menu.measure'),
            onAction: () => {
              session.send({ type: 'choose', tool: 'distance' }, false);
              session.send({ type: 'tap', at: place.at }, false);
            },
          },
          {
            id: 'rings',
            label: t('menu.rings'),
            onAction: () => {
              session.ringsAt(place.at);
            },
          },
          {
            id: 'centre',
            label: t('menu.centre'),
            onAction: () => {
              map.camera.flyTo(place.at);
            },
          },
          ...measuring.ofMap,
        ];

  return (
    <>
      <ContextMenu
        at={place}
        label={t('menu.label')}
        items={items}
        onClose={() => {
          setPlace(null);
        }}
      />
      <p
        className={styles['notice']}
        role="status"
        style={notice === null ? {} : { left: notice.middlePx }}
      >
        {notice?.text}
      </p>
    </>
  );
}
