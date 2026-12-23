---
status: accepted
date: 2026-12-23
decision-makers: Michael Gkotsis (owner)
source: M0 plan 10.4 (spike S-06); shared decisions 6.3 (no DR or PA id)
---
# Test the long press with Chromium's own touch emulation

## Context and Problem Statement
Spike S-06 asked for a long press of 800 ms, injected by `Input.dispatchTouchEvent`, that opens a menu. Drag, pinch and tap work by that injection. It makes no long press (M00-T18). How is the long press tested?

## Decision Drivers
- Mouse and touch are equal inputs: a long press opens what a right click opens.
- The test should use Chromium's gesture recogniser, not only our handlers.

## Considered Options
- `webContents.debugger.sendCommand` from the test (the plan's fallback a).
- Synthetic `TouchEvent` and `PointerEvent` objects in the page (the plan's fallback b).
- `Emulation.setEmitTouchEventsForMouse` (mobile), a mouse button held down as a finger.

## Decision Outcome
Chosen option: "`Emulation.setEmitTouchEventsForMouse`", because it is Chromium's own touch emulation and gesture recogniser. It is a substitute: it is neither of the plan's two fallbacks. The plan's fallbacks answer a failure to inject touch at all, and here injection works.

### Consequences
- Good, because the menu opens through Chromium's gesture handling, with no native context menu and no text selection.
- Bad, because the long press is proven only under emulation, not from a touch screen. A finger on real glass is part of the demo at stop A.

### Confirmation
No kept check holds the long press: nothing in the application opens on one yet. The first journey that does uses `longPress` of `packages/app/e2e/fixtures/touch.ts`. Spike S-06 proved the method at M00-T18, outcome `fallback-taken` on both systems; its code was deleted with the other spikes (ADR-0041).

## Pros and Cons of the Options
### `debugger.sendCommand`
- Bad, because it is another way to send the same protocol commands.

### Synthetic events in the page
- Bad, because they test our handlers and skip Chromium's gesture pipeline.

## More Information
Task M00-T18 (commit 86e8898).
