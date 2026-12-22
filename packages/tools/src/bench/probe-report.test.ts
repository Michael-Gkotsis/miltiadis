import { aHardwareProfile } from '@miltiadis/domain/testing';
import { expect, test } from 'vitest';
import { derate, renderBudgets, restate } from './probe-report.ts';

/** Invented runs of the loops; with `SUSTAINED_ROUND` one round is 3000, 1000, 11000 and 36000 operations. */
const OPS_PER_RUN = { sightLine: 1000, astar: 1000, threefry: 1000, recordEncode: 1000 };

/** A quick probe of an invented cloud VM: one round of it takes 1 ms when its sight line takes 25 ns. */
const cloud = (capturedAtMs: number, sightLineNsPerStep: number) =>
  aHardwareProfile({
    capturedAtMs,
    kernelLoops: {
      sightLineNsPerStep,
      astarNsPerExpansion: 15,
      threefryNsPerBlock: 50,
      recordEncodeNsPerRecord: 10,
    },
  });

/** A finished sustained run at `rounds` per second and worker. */
const done = (rounds: number) => ({
  status: 'done' as const,
  workers: 3 as const,
  seconds: 300 as const,
  windowOpsPerS: Array.from({ length: 30 }, () => 3 * rounds),
  perWorkerLastMinuteOpsPerS: rounds,
  singleSustainedOpsPerS: rounds,
});

test(
  "the budgets follow the plan's columns for 4 and 6 cores, and the factor follows the cloud median",
  { tags: ['format'] },
  () => {
    const gib = 1024 ** 3;
    const column = (cores: number) =>
      restate({
        physicalCores: cores,
        logicalCores: cores,
        knee: cores,
        totalBytes: 8 * gib,
        maxWasmSharedPages: 65_536,
      });
    expect(column(4)).toEqual({
      terrainWorkers: 1,
      batchWorkers: 3,
      batchTickMs: 0.2,
      terrainCacheBytes: Math.round(1.2 * gib),
      residentGb: 3.3,
    });
    expect(column(6)).toMatchObject({ terrainWorkers: 3, batchWorkers: 5, batchTickMs: 1 / 3 });

    // The oldest run is the sixth and does not count; the median of the other five is 25 ns.
    const runs = [1, 10, 20, 25, 1000, 1000].map((ns, i) => cloud(i + 1, ns));
    const machine = aHardwareProfile({ sustained: done(400) });
    // 400 rounds a second is 2.5 ms a round, against 1 ms.
    expect(derate(machine, runs, OPS_PER_RUN)).toMatchObject({ factor: 2.5 });
    expect(derate(machine, runs.slice(0, 2), OPS_PER_RUN)).toMatchObject({ factor: null });

    // A machine that scales worse than its cores: the changed rows are marked for the owner (PA-1).
    const lower = aHardwareProfile({
      sustained: done(400),
      workers: { scaling: [], knee: 2, utilityWorkerThreads: true },
      cpu: { model: 'Example CPU', logicalCores: 4, physicalCores: null },
    });
    const restated = renderBudgets(lower, runs, OPS_PER_RUN);
    expect(restated).toMatch(/\| Batch workers .*\| 3 \| 5 \| 1 \(changed\) \|/);
    expect(restated).toContain('Derating factor: **2.50**');
    // M5's 330 ns per expansion on the measured machine.
    expect(restated).toContain('| 825 ns |');
  },
);
