import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type FC,
} from 'react';
import { useTranslation } from 'react-i18next';
import { MeaningCard } from '@/features/measure/index.ts';
import { mapSettingsOf } from '@/shared/config/index.ts';
import { useGuideOffers } from '@/shared/guide-door/index.ts';
import { useCommands, useKeyOf, useRelief, watchGestures } from '@/shared/lib/index.ts';
import { IconButton, Toolbar } from '@/shared/ui/index.ts';
import { followView } from '../lib/follow-view.ts';
import { nextTiltDeg, RAISED_TILT_DEG } from '../lib/map-readings.ts';
import styles from './map-controls.module.css';
import type { MapPartProps } from './part-props.ts';
import { ShortcutsHelp } from './shortcuts-help.tsx';

/** Degrees of turn for each pixel that the compass is dragged, as for a right drag on the map. */
const DEG_PER_PX = 0.8;

const glyph = (path: string) => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d={path} />
  </svg>
);
const PLUS = glyph('M12 5v14M5 12h14');
const MINUS = glyph('M5 12h14');
/**
 * What is wanted at any moment, at the top right of the map: zoom, north and 3D (M1 plan 8; M2 plan, T39).
 * The whole map, the tilt and the heights are in the card "View"; their commands are here, with the map.
 */
export const MapControls: FC<MapPartProps> = ({ map, api }) => {
  const { t } = useTranslation('map-canvas');
  const keyOf = useKeyOf();
  const [settings] = useState(() => mapSettingsOf(api.settings));
  const { reliefTimes } = useSyncExternalStore(settings.store.subscribe, settings.store.getState);
  const { isRaised, canRaise } = useRelief(map);
  const needle = useRef<SVGPathElement>(null);
  const compass = useRef<HTMLDivElement>(null);
  const wasDragged = useRef(false);

  useEffect(() => {
    if (map === null) return undefined;
    return followView(map, (view) => {
      needle.current?.setAttribute('transform', `rotate(${String(-view.bearingDeg)} 12 12)`);
    });
  }, [map]);

  // Raised hills are seen from the side only, and the flat map is read from above.
  const toggleRelief = useCallback((): void => {
    if (map?.relief.canRaise() !== true) return;
    const isUp = map.relief.get() !== null;
    map.relief.set(isUp ? null : settings.store.getState().reliefTimes);
    map.camera.setPitch(isUp ? 0 : Math.max(RAISED_TILT_DEG, map.camera.view().pitchDeg));
  }, [map, settings]);
  const offers = useMemo(
    () => ({ relief: { run: canRaise ? toggleRelief : null } }),
    [canRaise, toggleRelief],
  );
  useGuideOffers(offers);

  /** ×1, ×2, ×3 and again; the words are for the key, whose button may be out of sight. */
  const nextTimes = (): string => {
    const now = map?.relief.get() ?? null;
    if (map === null || now === null) return canRaise ? t('said.flatFirst') : t('said.noHeights');
    const next = now === 1 ? 2 : now === 2 ? 3 : 1;
    // The map may stand at a view that was kept with other heights than those of the setting.
    map.relief.set(next);
    settings.setReliefTimes(next);
    return t('said.times', { times: next });
  };
  useCommands(
    map === null
      ? {}
      : {
          wholeMap() {
            map.camera.fitFrame();
            return undefined;
          },
          northUp() {
            map.camera.resetNorth();
            return undefined;
          },
          tilt() {
            map.camera.setPitch(nextTiltDeg(map.camera.view().pitchDeg, map.relief.get() !== null));
            return undefined;
          },
          relief() {
            toggleRelief();
            return canRaise ? undefined : t('said.noHeights');
          },
          heights: nextTimes,
        },
  );

  useEffect(() => {
    if (map !== null && map.relief.get() !== null) map.relief.set(reliefTimes);
  }, [map, reliefTimes]);

  // A drag along the compass turns the map: a way to rotate with one finger or a mouse button.
  useEffect(() => {
    const element = compass.current;
    if (map === null || element === null) return undefined;
    let lastX = 0;
    const listening = new AbortController();
    element.addEventListener(
      'pointerdown',
      () => {
        wasDragged.current = false;
      },
      { capture: true, signal: listening.signal },
    );
    const stop = watchGestures(element, (gesture) => {
      if (gesture.type === 'dragStart') {
        wasDragged.current = true;
        lastX = gesture.fromX;
      }
      if (gesture.type !== 'dragStart' && gesture.type !== 'dragMove') return;
      map.camera.rotateBy((gesture.x - lastX) * DEG_PER_PX, 0);
      lastX = gesture.x;
    });
    return () => {
      listening.abort();
      stop();
    };
  }, [map]);

  const isDisabled = map === null;
  // A press leaves the focus on the map, where `Space` with a drag moves it and presses no button.
  return (
    <div className={styles['row']}>
      {map !== null && <MeaningCard map={map} api={api} />}
      <div className={styles['controls']}>
        <Toolbar label={t('controls.zoom')} orientation="vertical">
          <IconButton
            label={t('controls.zoomIn')}
            shortcut="+"
            icon={PLUS}
            isDisabled={isDisabled}
            preventFocusOnPress
            onPress={() => map?.camera.zoomBy(1)}
          />
          <IconButton
            label={t('controls.zoomOut')}
            shortcut="−"
            icon={MINUS}
            isDisabled={isDisabled}
            preventFocusOnPress
            onPress={() => map?.camera.zoomBy(-1)}
          />
        </Toolbar>
        <Toolbar label={t('controls.view')} orientation="vertical">
          <div ref={compass} className={styles['compass']}>
            <IconButton
              label={t('controls.resetNorth')}
              shortcut={keyOf('northUp')}
              icon={
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <circle cx="12" cy="12" r="9" />
                  <path ref={needle} className={styles['needle']} d="M12 5l3 7h-6z" />
                </svg>
              }
              isDisabled={isDisabled}
              preventFocusOnPress
              onPress={() => {
                // The release that ends a drag is no press.
                if (!wasDragged.current) map?.camera.resetNorth();
                wasDragged.current = false;
              }}
            />
          </div>
          <IconButton
            label={t('controls.relief')}
            shortcut={keyOf('relief')}
            hint={canRaise || isDisabled ? t('controls.reliefHint') : t('controls.noHeights')}
            icon={<span className={styles['word']} data-word={t('controls.reliefWord')} />}
            isSelected={isRaised}
            isDisabled={!canRaise}
            onPress={toggleRelief}
          />
        </Toolbar>
        <ShortcutsHelp api={api} />
      </div>
    </div>
  );
};
