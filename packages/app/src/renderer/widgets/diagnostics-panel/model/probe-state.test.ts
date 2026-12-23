import { expect, test, vi } from 'vitest';
import { IDLE, transition, type ProbeEvent, type ProbeState } from './probe-state.ts';

const cancel = vi.fn();
const started: ProbeEvent = { kind: 'started', run: 1, mode: 'quick', atMs: 10, cancel };

/** The state after `events`, from idle. */
const after = (...events: readonly ProbeEvent[]): ProbeState => events.reduce(transition, IDLE);

test(
  'a probe runs from idle to done, failed or idle again, and a finished run hears nothing more',
  { tags: ['exit:M00-X08'] },
  () => {
    // The states of M0 plan 6.
    const running = after(started, { kind: 'step', run: 1, step: 'scaling', atMs: 20 });
    expect(running).toMatchObject({ kind: 'running', step: 'scaling', stepStartedMs: 20 });
    expect(transition(running, { kind: 'cancelled', run: 1 })).toMatchObject({ kind: 'idle' });
    expect(transition(running, { kind: 'failed', run: 1 })).toMatchObject({
      kind: 'failed',
      step: 'scaling',
    });
    const done = transition(running, { kind: 'finished', run: 1, results: {}, onBattery: false });
    expect(done.kind).toBe('done');

    // A second start while one runs, and what a cancelled run still says after a new one began.
    expect(transition(running, { ...started, run: 2 })).toBe(running);
    const next = after(started, { kind: 'cancelled', run: 1 }, { ...started, run: 2 });
    expect(transition(next, { kind: 'failed', run: 1 })).toBe(next);
    expect(transition(done, { kind: 'step', run: 1, step: 'loops', atMs: 30 })).toBe(done);
  },
);
