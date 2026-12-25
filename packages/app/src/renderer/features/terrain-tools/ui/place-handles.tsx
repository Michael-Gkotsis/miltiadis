/**
 * The places of the terrain tools for the keyboard: each takes the focus and moves by the arrow keys
 * (M2 plan 8; STD-A11Y-01).
 *
 * @remarks
 * Owns: a button over each place, and its keys.
 * Does not own: drawing the places (`terrain-toolbar.tsx`) or the pointer on them
 * (`use-tools-input.ts`): the buttons let every pointer through to the map.
 * Runs in: Electron renderer.
 */
import { useEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import type { Geodetic } from '@miltiadis/domain';
import type { MapAdapter } from '@/shared/map-adapter/index.ts';
import { placeNames } from '../lib/names.ts';
import { terrainToolsOf, type TerrainTools } from '../model/terrain-tools.ts';
import type { PlaceName } from '../model/tool-points.ts';
import styles from './terrain-tools.module.css';
import type { TerrainToolsProps } from './terrain-toolbar.tsx';
import { useNames } from './use-names.ts';

/** Cells east and north for each arrow. */
const STEPS: Readonly<Record<string, readonly [number, number]>> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, 1],
  ArrowDown: [0, -1],
};
const SHIFT_CELLS = 10;

interface PlaceHandleProps {
  readonly map: MapAdapter;
  readonly tools: TerrainTools;
  readonly end: PlaceName;
  readonly at: Geodetic;
  readonly label: string;
}

function PlaceHandle({ map, tools, end, at, label }: PlaceHandleProps) {
  const { t } = useTranslation('terrain-tools');
  const button = useRef<HTMLButtonElement>(null);
  const show = (): void => {
    const out = new Float64Array(2);
    map.camera.project(at.lonDeg, at.latDeg, out);
    const { width, height } = map.getBox();
    const [x = 0, y = 0] = out;
    if (x < 0 || y < 0 || x > width || y > height) map.camera.flyTo(at);
  };
  useEffect(() => {
    const place = (): void => {
      if (button.current === null) return;
      const out = new Float64Array(2);
      map.camera.project(at.lonDeg, at.latDeg, out);
      const { left, top } = map.getBox();
      const { offsetWidth, offsetHeight, style } = button.current;
      const x = Math.round(left + (out[0] ?? 0) - offsetWidth / 2);
      const y = Math.round(top + (out[1] ?? 0) - offsetHeight / 2);
      style.transform = `translate(${String(x)}px, ${String(y)}px)`;
    };
    place();
    // A place that its keys moved out of the picture is brought back into it.
    if (document.activeElement === button.current) show();
    return map.pointer.onChange(place);
  });
  const onKeyDown = (event: KeyboardEvent): void => {
    const step = STEPS[event.key];
    if (step === undefined || event.ctrlKey || event.altKey || event.metaKey) return;
    event.preventDefault();
    const cells = event.shiftKey ? SHIFT_CELLS : 1;
    tools.nudge(end, step[0] * cells, step[1] * cells);
  };
  return (
    <button
      ref={button}
      type="button"
      className={styles['handle']}
      aria-label={label}
      aria-description={t('handles.hint')}
      onFocus={show}
      onKeyDown={onKeyDown}
      onClick={() => {
        tools.hold(end);
        map.focus();
      }}
    />
  );
}

export function PlaceHandles({ map, terrain, api }: TerrainToolsProps) {
  const { t } = useTranslation('terrain-tools');
  const [tools] = useState(() => terrainToolsOf(map, terrain, api.settings));
  const { places, kept, openLine } = useSyncExternalStore(
    tools.store.subscribe,
    tools.store.getState,
  );
  const { line, observer } = places;
  const names = placeNames(
    kept.find(({ id }) => id === openLine),
    useNames(),
  );
  const handle = (end: PlaceName, at: Geodetic | null | undefined, label: string) =>
    at == null ? null : (
      <PlaceHandle key={end} map={map} tools={tools} end={end} at={at} label={label} />
    );
  return (
    <>
      {handle('a', line?.a, t('handles.a', { name: names.a }))}
      {handle('b', line?.b, t('handles.b', { name: names.b }))}
      {handle('observer', observer, t('handles.observer'))}
    </>
  );
}
