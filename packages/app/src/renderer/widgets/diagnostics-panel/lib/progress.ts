/**
 * How far a probe has come, from the step it is in and the time it has spent there (M0 plan 8).
 *
 * @remarks
 * Owns: the expected seconds of each step, and the percentage and the time left that follow from them.
 * The figures are estimates: they steer the bar and the text, nothing else.
 * Does not own: the steps (`../model/probe-state.ts`) or showing them.
 * Runs in: Electron renderer. No DOM.
 */
import { PROBE_STEPS, type ProbeMode, type ProbeStep } from '../model/probe-state.ts';

/** The length of the sustained run and of the one worker's run after it (M0 plan 4.9). */
export const SUSTAINED_SECONDS = 300;
export const SINGLE_SECONDS = 60;

const COMMON = { isolation: 1, buffers: 5, scaling: 6, 'ranged-read': 4, graphics: 11 } as const;

const SECONDS: Readonly<Record<ProbeMode, Readonly<Record<ProbeStep, number>>>> = {
  full: { ...COMMON, loops: 16, sustained: SUSTAINED_SECONDS, single: SINGLE_SECONDS },
  quick: { ...COMMON, loops: 12, sustained: 0, single: 0 },
};

/** Where a running probe stands. */
export interface Progress {
  /** 0 to 99. */
  readonly percent: number;
  readonly remainingS: number;
}

/** `onBattery` is `null` while it is not known; a full probe on battery has no sustained run. */
export function progressOf(
  mode: ProbeMode,
  onBattery: boolean | null,
  step: ProbeStep,
  inStepS: number,
): Progress {
  const seconds = SECONDS[onBattery === true ? 'quick' : mode];
  let done = 0;
  let total = 0;
  const at = PROBE_STEPS.indexOf(step);
  for (const [index, name] of PROBE_STEPS.entries()) {
    total += seconds[name];
    if (index < at) done += seconds[name];
  }
  done += Math.min(Math.max(0, inStepS), seconds[step]);
  return {
    // 100 is for a probe that has finished: a slow machine can outlast the estimate.
    percent: Math.min(99, Math.round((100 * done) / total)),
    remainingS: Math.round(total - done),
  };
}
