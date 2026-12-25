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
import { ViewsButton, type NamedViews } from '@/features/named-views/index.ts';
import { mapSettingsOf } from '@/shared/config/index.ts';
import { useGuideOffers } from '@/shared/guide-door/index.ts';
import { formatMeasure, shortcutOf, useKeyOf, watchGestures } from '@/shared/lib/index.ts';
import { IconButton, Toolbar } from '@/shared/ui/index.ts';
import { followView } from '../lib/follow-view.ts';
import { nextTiltDeg, RAISED_TILT_DEG } from '../lib/map-readings.ts';
import styles from './map-controls.module.css';
import type { MapPartProps } from './part-props.ts';
import { useRelief } from './use-relief.ts';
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
/** Four corners round a sheet. */
const WHOLE = glyph('M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5M9 9h6v6H9z');
const TILT = glyph('M3 18l6-12h6l6 12zM6 12h12');

interface MapControlsProps extends MapPartProps {
  readonly views: NamedViews;
}

/** Zoom, the whole map, north, 3D (M2 plan, T39) and tilt, the help (M1 plan 8) and the views, at the top right of the map. */
export const MapControls: FC<MapControlsProps> = ({ map, api, views }) => {
  const { t, i18n } = useTranslation('map-canvas');
  const keyOf = useKeyOf();
  const [settings] = useState(() => mapSettingsOf(api.settings));
  const { reliefTimes } = useSyncExternalStore(settings.store.subscribe, settings.store.getState);
  const { isRaised, times, canRaise } = useRelief(map);
  const [pitchDeg, setPitchDeg] = useState(0);
  const needle = useRef<SVGPathElement>(null);
  const compass = useRef<HTMLDivElement>(null);
  const wasDragged = useRef(false);

  useEffect(() => {
    if (map === null) return undefined;
    const stopView = followView(map, (view) => {
      needle.current?.setAttribute('transform', `rotate(${String(-view.bearingDeg)} 12 12)`);
    });
    const stopMoves = map.onMoveEnd((view) => {
      setPitchDeg(Math.round(view.pitchDeg));
    });
    return () => {
      stopView();
      stopMoves();
    };
  }, [map]);

  // Raised hills are seen from the side only, and the flat map is read from above.
  const toggleRelief = useCallback((): void => {
    if (map?.relief.canRaise() !== true) return;
    const isUp = map.relief.get() !== null;
    map.relief.set(isUp ? null : settings.store.getState().reliefTimes);
    map.camera.setPitch(isUp ? 0 : Math.max(RAISED_TILT_DEG, map.camera.view().pitchDeg));
  }, [map, settings]);
  // The guide raises the hills and never lays them flat, since its button says that it starts something.
  const offers = useMemo(
    () => ({
      relief: {
        run: canRaise
          ? () => {
              if (map?.relief.get() === null) toggleRelief();
            }
          : null,
      },
    }),
    [canRaise, map, toggleRelief],
  );
  useGuideOffers(offers);

  // The keys work from anywhere, as the buttons do.
  useEffect(() => {
    if (map === null) return undefined;
    const onKey = (event: KeyboardEvent): void => {
      const shortcut = shortcutOf(event);
      if (shortcut === 'wholeMap') map.camera.fitFrame();
      else if (shortcut === 'northUp') map.camera.resetNorth();
      else if (shortcut === 'tilt' && !event.repeat) {
        map.camera.setPitch(nextTiltDeg(map.camera.view().pitchDeg, map.relief.get() !== null));
      } else if (shortcut === 'relief' && !event.repeat) toggleRelief();
      else return;
      event.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, [map, toggleRelief]);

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
          <IconButton
            label={t('controls.wholeMap')}
            shortcut={keyOf('wholeMap')}
            icon={WHOLE}
            isDisabled={isDisabled}
            preventFocusOnPress
            onPress={() => map?.camera.fitFrame()}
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
          {times !== null && (
            <IconButton
              label={t('controls.times', { times })}
              hint={t('controls.timesHint')}
              icon={<span className={styles['word']} data-word={`×${String(times)}`} />}
              isSelected={times !== 1}
              onPress={() => {
                const next = times === 1 ? 2 : times === 2 ? 3 : 1;
                // The map may stand at a view that was kept with other heights than those of the setting.
                map?.relief.set(next);
                settings.setReliefTimes(next);
              }}
            />
          )}
          <IconButton
            label={t('controls.tilt', { degrees: formatMeasure(i18n.language, pitchDeg) })}
            shortcut={keyOf('tilt')}
            icon={TILT}
            isSelected={pitchDeg > 0}
            isDisabled={isDisabled}
            preventFocusOnPress
            onPress={() => map?.camera.setPitch(nextTiltDeg(map.camera.view().pitchDeg, isRaised))}
          />
        </Toolbar>
        <ShortcutsHelp api={api} />
        {map !== null && (
          <Toolbar label={t('controls.views')} orientation="vertical">
            <ViewsButton views={views} />
          </Toolbar>
        )}
      </div>
    </div>
  );
};
