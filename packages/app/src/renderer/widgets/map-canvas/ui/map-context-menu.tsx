/**
 * The menu of a place on the map: a right click, a long press or the context-menu key (M1 plan 8).
 *
 * @remarks
 * Owns: the items of the menu and what each does with the place it was opened at.
 * Does not own: telling the gesture apart (`shared/lib`), the look of the menu (`shared/ui`), the
 * text of a reference (`shared/lib`) or the clipboard (main, over `shared/api`).
 * Runs in: Electron renderer.
 */
import type { Geodetic } from '@miltiadis/domain';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { measureSessionOf } from '@/features/measure/index.ts';
import type { Api } from '@/shared/api/index.ts';
import { mapSettingsOf } from '@/shared/config/index.ts';
import { positionCopyText } from '@/shared/lib/index.ts';
import type { MapAdapter } from '@/shared/map-adapter/index.ts';
import { ContextMenu, VisuallyHidden } from '@/shared/ui/index.ts';

interface Place {
  readonly x: number;
  readonly y: number;
  readonly pointer: string;
  readonly at: Geodetic;
}

interface MapContextMenuProps {
  readonly map: MapAdapter;
  readonly api: Api;
}

export function MapContextMenu({ map, api }: MapContextMenuProps) {
  const { t } = useTranslation('map-canvas');
  const [settings] = useState(() => mapSettingsOf(api.settings));
  const [place, setPlace] = useState<Place | null>(null);
  const [said, setSaid] = useState('');

  useEffect(
    () =>
      map.pointer.onGesture((gesture) => {
        if (gesture.type !== 'longPress') return;
        const { x, y, pointer, at } = gesture;
        setPlace({ x, y, pointer, at });
      }),
    [map],
  );

  const copy = async (at: Geodetic): Promise<void> => {
    const { system, digits } = settings.store.getState();
    const text = positionCopyText(system, at, digits);
    if (text === null) {
      setSaid(t('menu.noReference'));
      return;
    }
    const written = await api.clipboard.writeText(text);
    setSaid(written.ok ? t('menu.copied', { text }) : t('menu.copyFailed'));
  };

  const items =
    place === null
      ? []
      : [
          { id: 'copy', label: t('menu.copy'), onAction: () => void copy(place.at) },
          {
            id: 'measure',
            label: t('menu.measure'),
            onAction: () => {
              const session = measureSessionOf(map, api.settings);
              session.send({ type: 'choose', tool: 'distance' });
              session.send({ type: 'tap', at: place.at });
            },
          },
          {
            id: 'rings',
            label: t('menu.rings'),
            onAction: () => {
              measureSessionOf(map, api.settings).ringsAt(place.at);
            },
          },
          {
            id: 'centre',
            label: t('menu.centre'),
            onAction: () => {
              map.camera.flyTo(place.at);
            },
          },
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
      <VisuallyHidden>
        <span aria-live="polite">{said}</span>
      </VisuallyHidden>
    </>
  );
}
