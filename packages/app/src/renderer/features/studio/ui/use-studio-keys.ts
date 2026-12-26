import { useEffect, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import {
  isPlain,
  shortcutIn,
  shortcutOf,
  STUDIO_KEYS,
  useKeymap,
  type Press,
  type StudioKey,
} from '@/shared/lib/index.ts';
import { stepActions } from '../model/step-actions.ts';
import type { Saving } from '../model/saving.ts';
import type { Studio } from '../model/studio.ts';
import { MOST_ZOOM } from './play-bar.tsx';

interface KeysProps {
  readonly studio: Studio;
  readonly saving: Saving;
  /** Of the time line. */
  readonly zoom: number;
  readonly onZoom: (zoom: number) => void;
  readonly onHelp: () => void;
  /** Writes the project to its file. */
  readonly onSaveProject: () => void;
}

/** What `F`, `+` and `-` act on when the time line was used last. */
const TIME_LINE = 'data-time-line';
/** An open list of choices, and the button that opens it, use letters, arrows and `Space` themselves. */
const CHOICES = '[role="listbox"], [aria-haspopup="listbox"]';
/** The arrows go through a choice of several that has the focus, not through the video. */
const goesThroughChoices = ({ key, ctrlKey, altKey, shiftKey, metaKey }: KeyboardEvent): boolean =>
  key.startsWith('Arrow') && !ctrlKey && !altKey && !shiftKey && !metaKey;
/** The guide beside the studio or over it scrolls by keys and closes with `Esc`. */
const GUIDE = '[data-guide]';
/** `Space` presses what has the focus. */
const PRESSED = 'button, a, summary, [role="button"], [role="switch"], input';
/** UNITS: CSS pixels. */
const MAP_STEP_PX = 100;
const SECOND_IN_FRAMES = 30;

/** Listens for the keys of the studio while it is on the page. */
export function useStudioKeys(props: KeysProps): void {
  const { t } = useTranslation('studio');
  const { hasLetters } = useKeymap();
  const { studio } = props;
  const steps = useMemo(() => stepActions(studio), [studio]);
  const latest = useRef({ ...props, wordsNew: '' });
  useEffect(() => {
    latest.current = { ...props, wordsNew: t('list.wordsNew') };
  });
  useEffect(() => {
    let isTimeLineLast = false;
    const onUse = ({ target }: Event): void => {
      isTimeLineLast = target instanceof Element && target.closest(`[${TIME_LINE}]`) !== null;
    };
    const saving = () => latest.current.saving;
    const pan = (dx: number, dy: number) => () => studio.mapNow()?.panBy(dx, dy);
    const zoomBy = (by: -1 | 1) => (): void => {
      const { zoom, onZoom } = latest.current;
      if (isTimeLineLast) onZoom(Math.min(MOST_ZOOM, Math.max(1, zoom * 2 ** by)));
      else studio.mapNow()?.camera.zoomBy(by);
    };
    const actions: Readonly<Record<StudioKey, () => void>> = {
      play: () => {
        if (studio.store.getState().direction === 0) studio.play();
        else studio.stop();
      },
      back: () => {
        steps.run(-1);
      },
      halt: studio.stop,
      on: () => {
        steps.run(1);
      },
      slower: () => {
        steps.speedBy(-1);
      },
      faster: () => {
        steps.speedBy(1);
      },
      frameBack: () => {
        steps.toFrame(-1);
      },
      frameOn: () => {
        steps.toFrame(1);
      },
      secondBack: () => {
        steps.toSecond(-1);
      },
      secondOn: () => {
        steps.toSecond(1);
      },
      edgeBack: () => {
        steps.toEdge(-1);
      },
      edgeOn: () => {
        steps.toEdge(1);
      },
      start: () => {
        studio.seek(0);
      },
      end: () => {
        studio.seek(studio.video()?.lengthMs ?? 0);
      },
      repeat: () => {
        studio.setRepeating(!studio.store.getState().isRepeating);
      },
      thingBefore: () => {
        steps.toThing(-1);
      },
      thingAfter: () => {
        steps.toThing(1);
      },
      beginHere: steps.beginHere,
      endHere: steps.endHere,
      earlierFrame: () => {
        steps.moveFrames(-1);
      },
      laterFrame: () => {
        steps.moveFrames(1);
      },
      earlierSecond: () => {
        steps.moveFrames(-SECOND_IN_FRAMES);
      },
      laterSecond: () => {
        steps.moveFrames(SECOND_IN_FRAMES);
      },
      appears: () => {
        studio.turnTo('appears');
      },
      changes: () => {
        studio.turnTo('changes');
      },
      leaves: () => {
        studio.turnTo('leaves');
      },
      changeHere: studio.changeHere,
      follow: steps.toggleFollowing,
      remove: () => {
        steps.remove(false);
      },
      removeClosing: () => {
        steps.remove(true);
      },
      duplicate: steps.duplicate,
      copyWay: steps.copyWay,
      useWay: steps.useWay,
      takeView: studio.takeView,
      words: () => {
        steps.addWords(latest.current.wordsNew);
      },
      thing: steps.addNext,
      film: () => {
        saving().open('film');
      },
      picture: () => {
        saving().open('moment');
      },
      whole: () => {
        if (isTimeLineLast) latest.current.onZoom(1);
        else studio.mapNow()?.camera.fitFrame();
      },
      closer: zoomBy(1),
      farther: zoomBy(-1),
      mapWest: pan(-MAP_STEP_PX, 0),
      mapEast: pan(MAP_STEP_PX, 0),
      mapNorth: pan(0, -MAP_STEP_PX),
      mapSouth: pan(0, MAP_STEP_PX),
      letGo: () => {
        if (studio.store.getState().direction !== 0) studio.stop();
        else studio.pick(null);
      },
      help: () => {
        latest.current.onHelp();
      },
    };
    const project: Partial<Record<string, () => void>> = {
      undo: studio.document.undo,
      redo: studio.document.redo,
      studio: studio.close,
      saveFile: () => {
        latest.current.onSaveProject();
      },
    };
    const onKey = (event: KeyboardEvent): void => {
      const { target } = event;
      // Alone it would open the hidden menu bar of the window, which takes the next key.
      if (event.key === 'Alt') event.preventDefault();
      // Behind the window "Save" nothing changes.
      if (saving().store.getState().isOpen) return;
      if (!(target instanceof Element) || target.closest(`${CHOICES}, ${GUIDE}`) !== null) return;
      if (event.key === ' ' && target.closest(PRESSED) !== null) return;
      if (goesThroughChoices(event) && target.matches('input[type="radio"]')) return;
      const name = shortcutIn(STUDIO_KEYS, event);
      const isAnswered = name !== null && (hasLetters || !STUDIO_KEYS[name].every(isLetter));
      const action = isAnswered ? actions[name] : project[shortcutOf(event) ?? ''];
      if (action === undefined) return;
      event.preventDefault();
      // The map has uses of its own for the arrows and for `+` and `-`.
      event.stopPropagation();
      // Saving needs a video; without one the window has nothing to say.
      if (studio.video() !== null || !isAnswered || name === 'help') action();
    };
    // Before the map, which listens on its canvas.
    window.addEventListener('keydown', onKey, { capture: true });
    window.addEventListener('pointerdown', onUse, { capture: true });
    window.addEventListener('focusin', onUse);
    return () => {
      window.removeEventListener('keydown', onKey, { capture: true });
      window.removeEventListener('pointerdown', onUse, { capture: true });
      window.removeEventListener('focusin', onUse);
    };
  }, [studio, steps, hasLetters]);
}

/** A letter or a sign alone, which a setting switches off; `Space` is neither. */
const isLetter = (press: Press): boolean =>
  isPlain(press) && !('key' in press && press.key === ' ');
