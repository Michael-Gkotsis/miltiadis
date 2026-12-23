/**
 * The states of a hardware probe run and the pure `transition` between them (M0 plan 6; STD-PAT-04).
 *
 * @remarks
 * Owns: the steps of a run, what each step's row holds, and the state union `idle`, `running`,
 * `done`, `failed`.
 * Does not own: doing the measurements (`../lib/run-probe.ts`) or holding the state
 * (`diagnostics-store.ts`).
 * Runs in: Electron renderer. No DOM.
 *
 * INVARIANT: every event names its run, and only the run that is current and still running changes
 * the state, so what a cancelled run says late cannot touch the next one.
 */
import type { GraphicsClass } from '@/shared/graphics/index.ts';

/** A full probe holds the sustained run; a quick one does not. */
export type ProbeMode = 'full' | 'quick';

/** The steps as the dialog lists them, in the order they run. */
export const PROBE_STEPS = [
  'isolation',
  'buffers',
  'scaling',
  'ranged-read',
  'graphics',
  'loops',
  'sustained',
  'single',
] as const;

/** One step of a run. */
export type ProbeStep = (typeof PROBE_STEPS)[number];

/** Why the sustained run or its baseline has no figure. */
export type NotRun = 'quick-mode' | 'on-battery' | 'cancelled';

/** What the finished steps measured, as their rows show it. */
export interface ProbeResults {
  readonly isolation: boolean;
  /** The largest total of shared memory held, in bytes. */
  readonly buffers: number;
  /** The knee of the worker scaling. */
  readonly scaling: number;
  /** The 95th percentile of a ranged read, in milliseconds. */
  readonly 'ranged-read': number;
  readonly graphics: GraphicsClass;
  /** How many kernel loops have finished. */
  readonly loops: number;
  readonly sustained: 'done' | NotRun;
  /** Rounds per second of one worker alone. */
  readonly single: number | NotRun;
}

interface Run {
  readonly run: number;
  readonly mode: ProbeMode;
  readonly results: Partial<ProbeResults>;
  /** `null` until main has said. */
  readonly onBattery: boolean | null;
}

/** Where the probe is. */
export type ProbeState =
  | { readonly kind: 'idle'; readonly wasCancelled: boolean }
  | (Run & {
      readonly kind: 'running';
      readonly step: ProbeStep;
      /** When the step began, on the clock of `performance.now`. */
      readonly stepStartedMs: number;
      /** Set once a cancel is under way or can change nothing any more. */
      readonly isStopping: boolean;
      readonly cancel: () => void;
    })
  | (Run & { readonly kind: 'done' })
  | (Run & { readonly kind: 'failed'; readonly step: ProbeStep });

/** What a run says, each with the number of its run. */
export type ProbeEvent =
  | {
      readonly kind: 'started';
      readonly run: number;
      readonly mode: ProbeMode;
      readonly atMs: number;
      readonly cancel: () => void;
    }
  | { readonly kind: 'power'; readonly run: number; readonly onBattery: boolean }
  | { readonly kind: 'step'; readonly run: number; readonly step: ProbeStep; readonly atMs: number }
  | { readonly kind: 'measured'; readonly run: number; readonly results: Partial<ProbeResults> }
  | { readonly kind: 'stopping'; readonly run: number }
  | {
      readonly kind: 'finished';
      readonly run: number;
      readonly results: Partial<ProbeResults>;
      /** At the end of the run, as the profile holds it. */
      readonly onBattery: boolean;
    }
  | { readonly kind: 'failed'; readonly run: number }
  | { readonly kind: 'cancelled'; readonly run: number };

/** Before the first run. */
export const IDLE: ProbeState = { kind: 'idle', wasCancelled: false };

/** The next state. */
export function transition(state: ProbeState, event: ProbeEvent): ProbeState {
  if (event.kind === 'started') {
    if (state.kind === 'running') return state;
    const { run, mode, atMs, cancel } = event;
    return {
      kind: 'running',
      run,
      mode,
      results: {},
      onBattery: null,
      step: PROBE_STEPS[0],
      stepStartedMs: atMs,
      isStopping: false,
      cancel,
    };
  }
  if (state.kind !== 'running' || state.run !== event.run) return state;
  const { run, mode, results, onBattery } = state;
  switch (event.kind) {
    case 'power':
      return { ...state, onBattery: event.onBattery };
    case 'step':
      return { ...state, step: event.step, stepStartedMs: event.atMs };
    case 'measured':
      return { ...state, results: { ...results, ...event.results } };
    case 'stopping':
      return { ...state, isStopping: true };
    case 'finished':
      return {
        kind: 'done',
        run,
        mode,
        results: { ...results, ...event.results },
        onBattery: event.onBattery,
      };
    case 'failed':
      return { kind: 'failed', run, mode, results, onBattery, step: state.step };
    case 'cancelled':
      return { kind: 'idle', wasCancelled: true };
  }
}
