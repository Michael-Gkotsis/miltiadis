import { useEffect, useRef, useState, type FC } from 'react';
import { useTranslation } from 'react-i18next';
import { formatMeasure, shortcutOf, watchGestures } from '@/shared/lib/index.ts';
import { IconButton, Toolbar } from '@/shared/ui/index.ts';
import { followView } from '../lib/follow-view.ts';
import { nextTiltDeg } from '../lib/map-readings.ts';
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
/** Four corners round a sheet. */
const WHOLE = glyph('M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5M9 9h6v6H9z');
const TILT = glyph('M3 18l6-12h6l6 12zM6 12h12');

/** Zoom, the whole map, north and tilt, and the help (M1 plan 8), at the top right of the map. */
export const MapControls: FC<MapPartProps> = ({ map }) => {
  const { t, i18n } = useTranslation('map-canvas');
  const [is3d, setIs3d] = useState(false);
  const [up, setUp] = useState(1);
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

  // The key brings the whole map back from anywhere, as the button does.
  useEffect(() => {
    if (map === null) return undefined;
    const onKey = (event: KeyboardEvent): void => {
      if (shortcutOf(event) !== 'wholeMap') return;
      event.preventDefault();
      map.camera.fitFrame();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, [map]);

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
  return (
    <div className={styles['controls']}>
      <Toolbar label={t('controls.zoom')} orientation="vertical">
        <IconButton
          label={t('controls.zoomIn')}
          icon={PLUS}
          isDisabled={isDisabled}
          onPress={() => map?.camera.zoomBy(1)}
        />
        <IconButton
          label={t('controls.zoomOut')}
          icon={MINUS}
          isDisabled={isDisabled}
          onPress={() => map?.camera.zoomBy(-1)}
        />
        <IconButton
          label={t('controls.wholeMap')}
          shortcut={t('press.letterF')}
          icon={WHOLE}
          isDisabled={isDisabled}
          onPress={() => map?.camera.fitFrame()}
        />
      </Toolbar>
      <Toolbar label={t('controls.view')} orientation="vertical">
        <div ref={compass} className={styles['compass']}>
          <IconButton
            label={t('controls.resetNorth')}
            icon={
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="12" cy="12" r="9" />
                <path ref={needle} className={styles['needle']} d="M12 5l3 7h-6z" />
              </svg>
            }
            isDisabled={isDisabled}
            onPress={() => {
              // The release that ends a drag is no press.
              if (!wasDragged.current) map?.camera.resetNorth();
              wasDragged.current = false;
            }}
          />
        </div>
        <IconButton
          label={is3d ? 'Flat map' : '3D map'}
          icon={<span style={{ fontWeight: 700, fontSize: 15 }}>3D</span>}
          isSelected={is3d}
          isDisabled={isDisabled}
          onPress={() => {
            map?.setRelief(is3d ? null : up);
            map?.camera.setPitch(is3d ? 0 : 60);
            setIs3d(!is3d);
          }}
        />
        {is3d && (
          <IconButton
            label={`Heights ×${String(up)}`}
            icon={<span style={{ fontWeight: 700, fontSize: 15 }}>×{up}</span>}
            isSelected={up !== 1}
            isDisabled={isDisabled}
            onPress={() => {
              const next = up === 3 ? 1 : up + 1;
              setUp(next);
              map?.setRelief(next);
            }}
          />
        )}
        <IconButton
          label={t('controls.tilt', { degrees: formatMeasure(i18n.language, pitchDeg) })}
          icon={TILT}
          isSelected={pitchDeg > 0}
          isDisabled={isDisabled}
          onPress={() => map?.camera.setPitch(nextTiltDeg(map.camera.view().pitchDeg))}
        />
      </Toolbar>
      <ShortcutsHelp />
    </div>
  );
};
