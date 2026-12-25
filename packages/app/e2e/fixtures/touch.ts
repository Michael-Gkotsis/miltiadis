/**
 * A touch screen for a window, through a DevTools protocol session (M0 plan 10.5; ADR-0034).
 *
 * @remarks
 * Owns: making the page touch-capable and the gestures: tap, drag, two fingers (pinch, twist and a
 * drag of both), hold and long press.
 * Does not own: what a journey expects of them.
 * Runs in: Node 24 (Playwright's runner).
 *
 * `Emulation.setTouchEmulationEnabled` gives the page what a touch screen gives it: touch points
 * (`navigator.maxTouchPoints`), a coarse pointer and no hover, and after the next load the touch
 * event handlers. It lasts as long as the session.
 *
 * Touches are `Input.dispatchTouchEvent`, which goes through Chromium's input pipeline: taps, drags
 * and two-finger gestures behave as from a screen. It makes no long press (ADR-0034), so `longPress` holds the
 * mouse button under `Emulation.setEmitTouchEventsForMouse`: Chromium's own touch emulation, whose
 * gesture recogniser turns that into touch events, a long press and its `contextmenu`.
 */
import type { CDPSession, Page } from '@playwright/test';

/** A point of the window, in CSS pixels. */
export interface Point {
  readonly x: number;
  readonly y: number;
}

/** The gestures of one window. */
export interface Touch {
  tap(at: Point): Promise<void>;
  /**
   * One finger from `from` to `to`, where it rests before it lifts, so nothing gets momentum. With
   * `pace` it moves in that many steps, one each `stepMs`, as a finger on a screen does.
   */
  drag(from: Point, to: Point, pace?: { steps: number; stepMs: number }): Promise<void>;
  /** Two fingers on a level line through `centre`, from `fromGap` pixels apart to `toGap` apart. */
  pinch(centre: Point, fromGap: number, toGap: number): Promise<void>;
  /** Two fingers that go where `at` puts them as its share of the gesture runs from 0 to 1. */
  twoFingers(at: (share: number) => readonly [Point, Point]): Promise<void>;
  /** A finger that stays for `ms` and lifts, as raw touch events. */
  hold(at: Point, ms: number): Promise<void>;
  /** A press of `ms` that Chromium recognises as a long press. */
  longPress(at: Point, ms: number): Promise<void>;
}

const STEPS = 10;
/** MapLibre takes a drag's momentum from its last 160 ms; a finger that rests longer has none. */
const REST_MS = 200;

/** The duration of a gesture: part of what is put in, never a wait for the application. */
const lasting = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

function touches(session: CDPSession) {
  return async (
    type: 'touchStart' | 'touchMove' | 'touchEnd',
    points: readonly Point[],
  ): Promise<void> => {
    await session.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: points.map((point, id) => ({ ...point, id })),
    });
  };
}

/** Holds the mouse button at `at` for `ms` while Chromium makes touch events of the mouse. */
async function emulatedPress(
  session: CDPSession,
  page: Page,
  at: Point,
  ms: number,
): Promise<void> {
  await session.send('Emulation.setEmitTouchEventsForMouse', {
    enabled: true,
    configuration: 'mobile',
  });
  const lifted = await page.evaluateHandle(() => ({
    done: new Promise<void>((resolve) => {
      window.addEventListener(
        'touchend',
        () => {
          resolve();
        },
        { capture: true, once: true },
      );
    }),
  }));
  // Not awaited: under this emulation Chromium answers a mouse event late or not at all. The page's
  // own `touchend` says that the press is over.
  const mouse = (type: 'mousePressed' | 'mouseReleased'): void => {
    session
      .send('Input.dispatchMouseEvent', { type, button: 'left', clickCount: 1, ...at })
      .catch(() => undefined);
  };
  mouse('mousePressed');
  await lasting(ms);
  mouse('mouseReleased');
  await lifted.evaluate(({ done }) => done);
  await lifted.dispose();
  await session.send('Emulation.setEmitTouchEventsForMouse', { enabled: false });
}

/** Gives the window of `page` a touch screen; reload the page to have it from the start. */
export async function createTouch(page: Page): Promise<Touch> {
  const session = await page.context().newCDPSession(page);
  await session.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  const send = touches(session);
  const along = (from: number, to: number, step: number, steps = STEPS): number =>
    from + ((to - from) * step) / steps;

  const twoFingers: Touch['twoFingers'] = async (at) => {
    await send('touchStart', at(0));
    for (let step = 1; step <= STEPS; step += 1) await send('touchMove', at(step / STEPS));
    await lasting(REST_MS);
    await send('touchEnd', []);
  };

  return {
    twoFingers,
    async tap(at) {
      // Chromium answers a touch once the page has dealt with it. A finger does not wait for that: on
      // a busy machine the tap would last as long as the page is busy, and be a long press.
      await Promise.all([send('touchStart', [at]), send('touchEnd', [])]);
    },
    async drag(from, to, pace = { steps: STEPS, stepMs: 0 }) {
      // Not waited for before the first move, as in `tap`.
      const start = send('touchStart', [from]);
      for (let step = 1; step <= pace.steps; step += 1) {
        const x = along(from.x, to.x, step, pace.steps);
        const y = along(from.y, to.y, step, pace.steps);
        await Promise.all([start, send('touchMove', [{ x, y }])]);
        if (pace.stepMs > 0) await lasting(pace.stepMs);
      }
      await lasting(REST_MS);
      await send('touchEnd', []);
    },
    pinch: (centre, fromGap, toGap) =>
      twoFingers((share) => {
        const gap = fromGap + (toGap - fromGap) * share;
        return [
          { x: centre.x - gap / 2, y: centre.y },
          { x: centre.x + gap / 2, y: centre.y },
        ];
      }),
    async hold(at, ms) {
      await send('touchStart', [at]);
      await lasting(ms);
      await send('touchEnd', []);
    },
    longPress: (at, ms) => emulatedPress(session, page, at, ms),
  };
}
