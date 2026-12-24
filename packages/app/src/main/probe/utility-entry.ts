/**
 * The probe utility process: what the hardware probe has to find out in a process of its own, away
 * from main (M0 plan 2.4, 2.7, 4.9; spikes S-04 and S-10).
 *
 * @remarks
 * Owns: threads that share one Wasm memory, positional file reads straight into such a memory, the
 * answer to main, and this process's top-level handler (STD-ERR-02).
 * Does not own: the messages (`utility-messages.ts`), a thread's work (`utility-thread.ts`), starting
 * and ending the process (`utility-client.ts`) or the profile (M00-T22).
 * Runs in: an Electron utility process, only while a probe or a spike runs.
 *
 * The process answers one request. The build gives it an entry of its own, `out/main/utility-entry.js`.
 */
import { open, readFile } from 'node:fs/promises';
import { errorFacts } from '@miltiadis/domain';
import { FIXED_BYTES } from '@miltiadis/domain/layout';
import { compileKernels, createSmallestMemory, u8At } from '@miltiadis/terrain/kernels';
import {
  probeByte,
  RANGE_BYTES,
  RANGE_COUNT,
  rangeOffsets,
} from '../../ipc-contract/probe-pattern.ts';
import { UtilityRequest, type ThreadReport, type UtilityReply } from './utility-messages.ts';
import startThread from './utility-thread.ts?nodeWorker';

const reply = (message: UtilityReply): void => {
  process.parentPort.postMessage(message);
};

/** Runs `count` threads over one shared memory until each has ended. */
async function runThreads(kernelsFile: string, count: number): Promise<UtilityReply> {
  const module = await compileKernels(new Uint8Array(await readFile(kernelsFile)));
  const memory = createSmallestMemory();
  const reports: ThreadReport[] = [];
  const ends = Array.from(
    { length: count },
    () =>
      new Promise<number>((resolve, reject) => {
        const thread = startThread({ workerData: { module, memory } });
        // SAFETY: only our thread posts here, and it posts its one report.
        thread.on('message', (report) => reports.push(report as ThreadReport));
        thread.on('error', reject);
        thread.on('exit', resolve);
      }),
  );
  const exitCodes = await Promise.all(ends);
  return { kind: 'threads', reports, exitCodes };
}

/**
 * Reads seeded ranges of the probe file into the tile pool of a shared Wasm memory, with no buffer in
 * between. No thread attaches to this memory, so its tile pool is free to write.
 */
async function readIntoShared(file: string, bytes: number, seed: number): Promise<UtilityReply> {
  const view = u8At(createSmallestMemory(), FIXED_BYTES, RANGE_BYTES);
  const handle = await open(file, 'r');
  let right = 0;
  try {
    for (const start of rangeOffsets(seed, RANGE_COUNT, bytes - RANGE_BYTES + 1)) {
      const { bytesRead } = await handle.read(view, 0, RANGE_BYTES, start);
      const same = view.every((byte, i) => byte === probeByte(seed, start + i));
      if (bytesRead === RANGE_BYTES && same) right += 1;
    }
  } finally {
    await handle.close();
  }
  return { kind: 'read-into-shared', right, ranges: RANGE_COUNT };
}

function perform(request: UtilityRequest): Promise<UtilityReply> {
  switch (request.kind) {
    case 'threads':
      return runThreads(request.kernelsFile, request.threads);
    case 'read-into-shared':
      return readIntoShared(request.file, request.fileBytes, request.seed);
  }
}

const fault = (error: unknown): void => {
  reply({ kind: 'fault', facts: errorFacts(error) });
};
process.on('uncaughtException', fault);
// Electron only warns of an unhandled rejection; Node's default would raise it as an exception.
process.on('unhandledRejection', fault);
process.parentPort.once('message', ({ data }) => {
  // Main has the answer when it writes again: only then is it safe to end.
  process.parentPort.once('message', () => {
    process.exit(0);
  });
  void perform(UtilityRequest.parse(data)).then(reply);
});
