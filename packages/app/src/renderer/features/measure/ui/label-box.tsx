/**
 * The field in which the label of a drawing is typed, on the map beside the drawing (M1 plan 8).
 *
 * @remarks
 * Owns: the field, its place on the screen and when it closes.
 * Does not own: the label (`../model`) or how it is drawn (`../lib/overlay-layers.ts`).
 * Runs in: Electron renderer.
 */
import { useEffect, useRef, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import type { MapAdapter } from '@/shared/map-adapter/index.ts';
import { TextField } from '@/shared/ui/index.ts';
import { pixelOf } from '../lib/draw-live.ts';
import { isWords } from '../model/kinds.ts';
import type { MeasureSession } from '../model/measure-session.ts';
import styles from './measure-tools.module.css';

/**
 * After a tap a touch screen also sends the mouse events of old, which give the map the focus just
 * after the field took it. Within this time the field takes it back.
 */
const SETTLING_MS = 500;

interface LabelBoxProps {
  readonly map: MapAdapter;
  readonly session: MeasureSession;
}

export function LabelBox({ map, session }: LabelBoxProps) {
  const { t } = useTranslation('measure');
  const typed = useSyncExternalStore(session.store.subscribe, () => {
    const { committed, typingId } = session.store.getState();
    return committed.find(({ id }) => id === typingId);
  });
  const box = useRef<HTMLFormElement>(null);
  const at = typed?.points.at(-1);
  const id = typed?.id;
  const openedAt = useRef(0);
  useEffect(() => {
    openedAt.current = performance.now();
  }, [id]);
  useEffect(() => {
    if (at === undefined) return undefined;
    // With the ground, so that the field stays by its place when the map moves.
    const place = (): void => {
      const surface = map.getBox();
      const [x, y] = pixelOf(map.camera, at);
      if (box.current === null) return;
      const { offsetWidth, offsetHeight } = box.current;
      const left = Math.min(Math.max(surface.left, surface.left + x), surface.right - offsetWidth);
      const below = surface.top + y + 14;
      const top = Math.min(Math.max(surface.top, below), surface.bottom - offsetHeight);
      box.current.style.transform = `translate(${String(Math.round(left))}px, ${String(Math.round(top))}px)`;
    };
    place();
    return map.pointer.onChange(place);
  }, [map, at]);

  if (typed === undefined) return null;
  const close = (): void => {
    session.type(null);
    map.focus();
  };
  return (
    <form
      key={typed.id}
      ref={box}
      className={styles['typing']}
      onSubmit={(event) => {
        event.preventDefault();
        close();
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') close();
      }}
      onBlur={({ target }) => {
        if (performance.now() - openedAt.current > SETTLING_MS) session.type(null);
        else {
          requestAnimationFrame(() => {
            target.focus();
          });
        }
      }}
    >
      <TextField
        label={isWords(typed.kind) ? t('editor.text') : t('editor.label')}
        value={typed.label}
        onChange={(label) => {
          session.update(typed.id, { label });
        }}
        autoFocus
      />
    </form>
  );
}
