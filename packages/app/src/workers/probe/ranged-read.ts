/**
 * Ranged reads of the probe file through `app://bundle/~probe/` (M0 plan 4.9; spike S-03).
 *
 * @remarks
 * Owns: one sequential read and 200 seeded ranges of 64 KiB, each answer checked (`206`, its
 * `Content-Range`, every byte against the generator), and their timing.
 * Does not own: the handler (`../../main/protocol/`), the file (`../../main/probe/probe-file.ts`) or its
 * content (`../../ipc-contract/probe-pattern.ts`).
 * Runs in: Web Worker. The file sits in the system file cache, so this times the handler path and not
 * the disk.
 */
import { err, ok, type Result } from '@miltiadis/domain';
import {
  percentile,
  probeByte,
  RANGE_BYTES,
  RANGE_COUNT,
  rangeOffsets,
} from '../../ipc-contract/probe-pattern.ts';
import type { RangedReadPart } from '../probe-messages.ts';

/** The file to read. */
export interface ProbeFile {
  readonly url: string;
  readonly fileBytes: number;
  readonly seed: number;
}

/** What a read got wrong. */
export type ReadProblem = 'read.status' | 'read.content-range' | 'read.length' | 'read.bytes';

/** Distance of the bytes that the sequential read compares; the ranged reads compare every byte. */
const SAMPLE = 4099;

/** Reads one range; the milliseconds it took. */
async function readRange(file: ProbeFile, start: number): Promise<Result<number, ReadProblem>> {
  const end = start + RANGE_BYTES - 1;
  const range = `${String(start)}-${String(end)}`;
  const started = performance.now();
  const response = await fetch(file.url, { headers: { Range: `bytes=${range}` } });
  const body = new Uint8Array(await response.arrayBuffer());
  const ms = performance.now() - started;
  if (response.status !== 206) return err('read.status');
  if (response.headers.get('Content-Range') !== `bytes ${range}/${String(file.fileBytes)}`) {
    return err('read.content-range');
  }
  if (body.length !== RANGE_BYTES) return err('read.length');
  const right = body.every((byte, i) => byte === probeByte(file.seed, start + i));
  return right ? ok(ms) : err('read.bytes');
}

/** Reads the whole file once; megabytes per second. */
async function readAll(file: ProbeFile): Promise<Result<number, ReadProblem>> {
  const started = performance.now();
  const response = await fetch(file.url);
  if (response.status !== 200 || response.body === null) return err('read.status');
  const reader = response.body.getReader();
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    for (let i = (SAMPLE - (total % SAMPLE)) % SAMPLE; i < value.length; i += SAMPLE) {
      if (value[i] !== probeByte(file.seed, total + i)) return err('read.bytes');
    }
    total += value.length;
  }
  if (total !== file.fileBytes) return err('read.length');
  return ok(total / 1e6 / ((performance.now() - started) / 1000));
}

/** Measures the reads of `file`; the first wrong answer ends the measurement. */
export async function measureRangedRead(
  file: ProbeFile,
): Promise<Result<RangedReadPart, ReadProblem>> {
  const sequential = await readAll(file);
  if (!sequential.ok) return sequential;
  const times: number[] = [];
  for (const start of rangeOffsets(file.seed, RANGE_COUNT, file.fileBytes - RANGE_BYTES + 1)) {
    const read = await readRange(file, start);
    if (!read.ok) return read;
    times.push(read.value);
  }
  times.sort((a, b) => a - b);
  return ok({
    fileBytes: file.fileBytes,
    sequentialMbPerS: Math.round(sequential.value),
    range64kP50Ms: Math.round(percentile(times, 0.5) * 100) / 100,
    range64kP95Ms: Math.round(percentile(times, 0.95) * 100) / 100,
  });
}
