/**
 * The spike report file, version 1 (M0 plan 3.10; `docs/formats/spike-report.md`).
 *
 * @remarks
 * Owns: `SpikeReport`, `docs/spikes/M0-spike-report.<system>.json`, written by the spike suite on
 * each system.
 * Does not own: the spikes (M00-T13 and later) or the hand-written `M0-spike-report.md` that states
 * the decision taken for every fallback.
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * Every field carries a description (STD-CMT-21).
 *
 * @see docs/plans/M00-foundations.md sections 3.10 and 10.4
 */
import * as z from 'zod/mini';
import { HardwareProfile } from './hardware-profile.ts';

/** The spike report file, version 1. */
export const SpikeReport = z.strictObject({
  kind: z.literal('spike-report').check(z.describe('File kind; always spike-report.')),
  schemaVersion: z.literal(1).check(z.describe('Format version; this schema reads only 1.')),
  system: z.enum(['win32', 'linux']).check(z.describe('The system the suite ran on.')),
  commit: z.string().check(z.describe('Source commit that was tested.')),
  runtime: HardwareProfile.shape.runtime,
  spikes: z
    .array(
      z.strictObject({
        id: z.string().check(z.regex(/^S-\d{2}$/), z.describe('Spike id such as S-01.')),
        title: z.string().check(z.describe('What the spike proves.')),
        outcome: z
          .enum(['pass', 'fail', 'fallback-taken', 'not-run'])
          .check(
            z.describe(
              'Result against the spike criterion; a fallback taken is recorded in a decision.',
            ),
          ),
        measured: z
          .record(z.string(), z.union([z.number(), z.boolean(), z.string()]))
          .check(z.describe('The numbers and facts the spike recorded, by name.')),
        note: z
          .string()
          .check(z.maxLength(400), z.describe('A short note for the reader of the report.')),
      }),
    )
    .check(z.describe('One entry per spike that ran or was skipped.')),
});

/** A parsed spike report. */
export type SpikeReport = z.infer<typeof SpikeReport>;
