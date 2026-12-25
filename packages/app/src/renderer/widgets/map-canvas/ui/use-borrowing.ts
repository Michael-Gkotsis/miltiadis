import { useEffect } from 'react';
import type { MeasureSession } from '@/features/measure/index.ts';
import type { TerrainTools } from '@/features/terrain-tools/index.ts';
import { isToolShortcut, shortcutOf } from '@/shared/lib/index.ts';
import { createBorrowing } from '../model/borrow-tool.ts';

type Hand =
  | { readonly set: 'terrain'; readonly tool: Parameters<TerrainTools['choose']>[0] }
  | {
      readonly set: 'measure';
      readonly tool: ReturnType<MeasureSession['store']['getState']>['draft']['tool'];
    };

/** Lets a tool's key that is held only borrow the tool, in either set of tools (ADR-0087). */
export function useBorrowing(measure: MeasureSession, tools: TerrainTools): void {
  useEffect(() => {
    let isPressed = false;
    const giveBack = (to: Hand): void => {
      if (measure.store.getState().draft.points.length > 0) measure.send({ type: 'finish' });
      const { tool, places } = tools.store.getState();
      // A line that has only its first end is not asked for.
      if (tool !== null && places.line?.b === null) tools.clearLine();
      if (to.set === 'terrain') tools.choose(to.tool);
      else measure.send({ type: 'choose', tool: to.tool });
    };
    const borrowing = createBorrowing<Hand>({
      current() {
        const { tool } = tools.store.getState();
        return tool === null
          ? { set: 'measure', tool: measure.store.getState().draft.tool }
          : { set: 'terrain', tool };
      },
      giveBack,
      isBusy: () => isPressed || measure.store.getState().typingId !== null,
    });

    const listening = new AbortController();
    const options = { capture: true, signal: listening.signal };
    window.addEventListener(
      'keydown',
      (event) => {
        if (event.key === 'Escape' && measure.store.getState().typingId === null) borrowing.drop();
        const isOfTool = isToolShortcut(shortcutOf(event));
        if (!borrowing.keyDown(event.code, isOfTool, event.repeat)) return;
        event.preventDefault();
        event.stopImmediatePropagation();
      },
      options,
    );
    window.addEventListener(
      'keyup',
      (event) => {
        borrowing.keyUp(event.code);
      },
      options,
    );
    window.addEventListener(
      'pointerdown',
      ({ target, button }) => {
        if (button !== 0 || !(target instanceof HTMLCanvasElement)) return;
        isPressed = true;
        borrowing.press();
      },
      options,
    );
    // After the tools have had the release, which ends what they draw.
    const release = (): void => {
      window.setTimeout(() => {
        isPressed = false;
        borrowing.settle();
      });
    };
    window.addEventListener('pointerup', release, options);
    window.addEventListener('pointercancel', release, options);
    window.addEventListener(
      'blur',
      ({ target }) => {
        // In the capture phase the blur of every element passes here too.
        if (target === window) borrowing.drop();
      },
      options,
    );
    const stopTyping = measure.store.subscribe(({ typingId }, before) => {
      if (typingId === null && before.typingId !== null) window.setTimeout(borrowing.settle);
    });
    return () => {
      listening.abort();
      stopTyping();
    };
  }, [measure, tools]);
}
