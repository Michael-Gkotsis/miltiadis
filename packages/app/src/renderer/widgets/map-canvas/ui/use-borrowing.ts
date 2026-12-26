import { useEffect } from 'react';
import type { MeasureSession } from '@/features/measure/index.ts';
import type { TerrainTools } from '@/features/terrain-tools/index.ts';
import { cardOnShow, isToolShortcut, shortcutOf } from '@/shared/lib/index.ts';
import { createBorrowing } from '../model/borrow-tool.ts';
import { hasOnlyBegun } from '../model/only-begun.ts';

type MeasureTool = ReturnType<MeasureSession['store']['getState']>['draft']['tool'];
type TerrainTool = NonNullable<Parameters<TerrainTools['choose']>[0]>;
type Hand = MeasureTool | TerrainTool;

const isTerrainTool = (tool: Hand): tool is TerrainTool =>
  tool === 'sight' || tool === 'profile' || tool === 'view';

/** Lets a tool's key that is held only borrow the tool, in either set of tools (ADR-0087). */
export function useBorrowing(measure: MeasureSession, tools: TerrainTools): void {
  useEffect(() => {
    let isPressed = false;
    const giveBack = (to: Hand): void => {
      if (measure.store.getState().draft.points.length > 0) measure.send({ type: 'finish' });
      if (isTerrainTool(to)) {
        // It closes the readout of the drawing, as always when a terrain tool is taken up.
        tools.choose(to);
        return;
      }
      const { shownId, picked } = measure.store.getState();
      measure.send({ type: 'choose', tool: to });
      // What was just drawn stays shown, as it does with Select.
      measure.store.setState({ shownId, picked });
    };
    const borrowing = createBorrowing<Hand>({
      current: () => tools.store.getState().tool ?? measure.store.getState().draft.tool,
      giveBack,
      hasOnlyBegun() {
        const { tool, places } = tools.store.getState();
        return hasOnlyBegun(tool, places, measure.store.getState().draft);
      },
      isBusy: () => isPressed || measure.store.getState().typingId !== null,
    });

    const listening = new AbortController();
    const options = { capture: true, signal: listening.signal };
    window.addEventListener(
      'keydown',
      (event) => {
        if (event.key === 'Escape' && measure.store.getState().typingId === null) borrowing.drop();
        // With a card of the bar open a letter is the card's, or takes the tool up for good.
        if (cardOnShow.getState().id !== null) return;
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
      // Not in the capture phase: a press that moves the map with `Space` does not come this far.
      { signal: listening.signal },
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
