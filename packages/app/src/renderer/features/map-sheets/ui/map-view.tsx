import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { PreparedSheet } from '@/shared/api/index.ts';
import type { MapAdapter } from '@/shared/map-adapter/index.ts';
import { Slider } from '@/shared/ui/index.ts';
import {
  laidTiles,
  outlineOn,
  paintSheet,
  saidGround,
  sheetGround,
  type PaintedSheet,
} from '../lib/paint-sheet.ts';
import { wholeSheet } from '../lib/view-tiles.ts';
import type { Placing, PlacingState } from '../model/placing.ts';
import styles from './map-sheets.module.css';
import { useSurface } from './use-surface.ts';

/** The pictures of `urls` that have come. */
function useImages(urls: readonly string[]): ReadonlyMap<string, HTMLImageElement> {
  const [images, setImages] = useState<ReadonlyMap<string, HTMLImageElement>>(new Map());
  useEffect(() => {
    let isGone = false;
    for (const url of urls) {
      const image = new Image();
      image.onload = () => {
        if (!isGone) setImages((before) => new Map(before).set(url, image));
      };
      image.src = url;
    }
    return () => {
      isGone = true;
    };
  }, [urls]);
  return images;
}

const FIRST_STRENGTH = 60;

interface MapViewProps {
  readonly map: MapAdapter;
  readonly isSouth: boolean;
  readonly placing: Placing;
  readonly sheet: PreparedSheet;
  readonly state: PlacingState;
}

/** The map of the window, borrowed and laid flat, with the sheet over it where its points put it. */
export function MapView({ map, isSouth, placing, sheet, state }: MapViewProps) {
  const { t } = useTranslation('map-sheets');
  const { points, margin, grid, judged, isByFile, isWhiteClear } = state;
  const place = useRef<HTMLDivElement>(null);
  const surface = useRef<HTMLDivElement>(null);
  const [strength, setStrength] = useState(FIRST_STRENGTH);
  useEffect(() => {
    if (place.current === null) return undefined;
    const before = map.camera.pose();
    const giveBack = map.mount(place.current);
    map.camera.jumpTo({ ...before, bearingDeg: 0, pitchDeg: 0, relief: null });
    return () => {
      map.preview.clear();
      giveBack();
      map.camera.jumpTo(before);
      map.focus();
    };
  }, [map]);

  const tiles = useMemo(() => wholeSheet(sheet), [sheet]);
  const urls = useMemo(() => tiles.map(({ url }) => url), [tiles]);
  const images = useImages(urls);
  const groundOf = useMemo(
    () => sheetGround(sheet, judged, isByFile, isSouth),
    [sheet, judged, isByFile, isSouth],
  );
  const painted = useMemo((): PaintedSheet => {
    const said = isByFile
      ? []
      : points.flatMap((point) => {
          const ground = saidGround(point, grid, isSouth);
          const isOdd = judged.odd?.id === point.id;
          return ground === null ? [] : [{ id: point.id, ground, isOdd }];
        });
    return {
      tiles: groundOf === null ? [] : laidTiles(tiles, images, groundOf),
      outline: groundOf === null ? [] : outlineOn(sheet, margin, groundOf),
      strength: strength / 100,
      isWhiteClear,
      points: said,
    };
  }, [
    tiles,
    images,
    groundOf,
    sheet,
    margin,
    strength,
    isWhiteClear,
    points,
    grid,
    judged,
    isByFile,
    isSouth,
  ]);
  useEffect(() => {
    map.preview.draw((ctx, camera) => {
      paintSheet(ctx, camera, painted);
    });
  }, [map, painted]);

  // Once, when the sheet first has a place: later the planner looks where they want.
  const isPlaced = groundOf !== null;
  const latest = useRef(painted);
  useEffect(() => {
    latest.current = painted;
  });
  useEffect(() => {
    if (!isPlaced || latest.current.outline.length < 3) return;
    const { outline } = latest.current;
    const [lons, lats] = [outline.map(([lon]) => lon), outline.map(([, lat]) => lat)];
    map.camera.fitBox({
      west: Math.min(...lons),
      east: Math.max(...lons),
      south: Math.min(...lats),
      north: Math.max(...lats),
    });
  }, [map, isPlaced]);

  useSurface(surface, {
    onPan(dx, dy) {
      map.panBy(-dx, -dy, 0);
    },
    onZoom(factor, x, y) {
      const [ground, after] = [new Float64Array(2), new Float64Array(2)];
      map.camera.unproject(x, y, ground);
      const pose = map.camera.pose();
      map.camera.jumpTo({ ...pose, zoom: pose.zoom + Math.log2(factor) }, true);
      map.camera.project(ground[0] ?? 0, ground[1] ?? 0, after);
      map.panBy((after[0] ?? x) - x, (after[1] ?? y) - y, 0);
    },
    onPress(x, y) {
      if (isByFile) return;
      const out = new Float64Array(2);
      map.camera.unproject(x, y, out);
      placing.pressMap([out[0] ?? 0, out[1] ?? 0]);
    },
  });
  return (
    <section className={styles['half']} aria-label={t('place.map')}>
      <header className={styles['halfHeader']}>
        <h3>{t('place.map')}</h3>
        {!isByFile && <span>{t('place.pressMap')}</span>}
      </header>
      <div className={styles['desk']}>
        <div ref={place} inert className={styles['map']} />
        <div
          ref={surface}
          className={styles['surface']}
          role="application"
          tabIndex={0}
          aria-label={t('place.mapArea')}
          data-pressable={!isByFile || undefined}
        />
        {isPlaced && (
          <div className={styles['over']}>
            <Slider
              label={t('place.over')}
              value={strength}
              min={0}
              max={100}
              valueText={t('row.percent', { percent: String(strength) })}
              onChange={setStrength}
            />
          </div>
        )}
      </div>
    </section>
  );
}
