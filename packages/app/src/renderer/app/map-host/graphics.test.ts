import { describe, expect, test } from 'vitest';
import { graphicsClassOf, type GraphicsReport } from '@/shared/graphics/index.ts';
import {
  initialGraphicsState,
  transition,
  type GraphicsEvent,
  type GraphicsState,
} from './graphics.ts';

const gpu = { renderer: 'ANGLE (AMD, AMD Radeon Vega 10 Graphics, OpenGL 4.6)' };

describe('the graphics check of the shell', () => {
  // The names are those of M0 plan 4.10.
  test(
    'calls a graphics adapter hardware only when the strict context gives a real renderer',
    { tags: ['exit:M00-X07'] },
    () => {
      const rows: readonly (readonly [GraphicsReport, string])[] = [
        [{ strict: gpu, lenient: gpu }, 'hardware'],
        [{ strict: null, lenient: gpu }, 'software'],
        [{ strict: { renderer: 'ANGLE (Google, SwiftShader Device)' }, lenient: null }, 'software'],
        [{ strict: { renderer: 'llvmpipe (LLVM 15.0.7, 256 bits)' }, lenient: null }, 'software'],
        [{ strict: { renderer: 'Microsoft Basic Render Driver' }, lenient: null }, 'software'],
        [{ strict: null, lenient: null }, 'none'],
      ];
      for (const [report, expected] of rows) {
        expect.soft(graphicsClassOf(report), JSON.stringify(report)).toBe(expected);
      }
    },
  );

  test(
    'leaves blocked only through a new check and lets only a shown warning be dismissed',
    { tags: ['exit:M00-X07'] },
    () => {
      const ok: GraphicsState = { kind: 'ok' };
      const shown: GraphicsState = { kind: 'software', isWarningShown: true };
      const dismissed: GraphicsState = { kind: 'software', isWarningShown: false };
      const blocked: GraphicsState = { kind: 'blocked' };
      const dismiss: GraphicsEvent = { kind: 'warning-dismissed' };
      const lost: GraphicsEvent = { kind: 'context-unavailable' };
      const found: GraphicsEvent = { kind: 'checked', graphicsClass: 'software' };
      expect(
        (['hardware', 'software', 'none'] as const).map((c) => initialGraphicsState(c)),
      ).toEqual([ok, shown, blocked]);
      const rows: readonly (readonly [GraphicsState, GraphicsEvent, GraphicsState])[] = [
        [shown, dismiss, dismissed],
        [ok, dismiss, ok],
        [blocked, dismiss, blocked],
        [ok, lost, blocked],
        [shown, lost, blocked],
        [blocked, lost, blocked],
        [blocked, found, shown],
      ];
      for (const [state, event, next] of rows) {
        expect.soft(transition(state, event), `${state.kind} + ${event.kind}`).toEqual(next);
      }
    },
  );
});
