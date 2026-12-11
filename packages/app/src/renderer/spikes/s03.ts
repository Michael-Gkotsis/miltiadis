/**
 * Spike S-03: ranged reads through `app://bundle/~probe/` (M0 plan 4.9, 10.4).
 *
 * @remarks
 * Owns: the S-03 criterion: 200 seeded ranges of 64 KiB each answer `206` with a correct
 * `Content-Range` and every byte equal to the generator; the p95 latency is recorded. It also
 * records one sequential read, and the three edge forms (`bytes=-n`, an open range at the end, an
 * unsatisfiable range answered `416`).
 * Does not own: the handler (`main/protocol/handler.ts`), the file (`main/probe/probe-file.ts`) or
 * the `protocol.registerSource()` comparison, which main measures (it cannot be read from this page:
 * `connect-src 'self'` allows the one origin only).
 * Runs in: Electron renderer (sandboxed). The file sits in the system file cache, so this measures
 * the handler path and not the disk (plan 4.9).
 */
import {
  percentile,
  PROBE_FILE_BYTES,
  PROBE_SEED,
  PROBE_URL_PATH,
  probeByte,
  RANGE_BYTES,
  RANGE_COUNT,
  rangeOffsets,
} from '../../ipc-contract/probe-pattern.ts';
import { publishError, publishResult } from './spike-result.ts';

const URL_OF_PROBE = new URL(PROBE_URL_PATH, location.origin).href;

/** Reads `bytes=start-end` and returns the problems found (empty when the answer is right). */
async function readRange(start: number, end: number): Promise<{ problems: string[]; ms: number }> {
  const t0 = performance.now();
  const response = await fetch(URL_OF_PROBE, {
    headers: { Range: `bytes=${String(start)}-${String(end)}` },
  });
  const body = new Uint8Array(await response.arrayBuffer());
  const ms = performance.now() - t0;
  const problems: string[] = [];
  if (response.status !== 206)
    problems.push(`status ${String(response.status)} at ${String(start)}`);
  const want = `bytes ${String(start)}-${String(end)}/${String(PROBE_FILE_BYTES)}`;
  if (response.headers.get('Content-Range') !== want)
    problems.push(`Content-Range at ${String(start)}`);
  if (body.length !== end - start + 1)
    problems.push(`length ${String(body.length)} at ${String(start)}`);
  else {
    for (let i = 0; i < body.length; i += 1) {
      if (body[i] !== probeByte(PROBE_SEED, start + i)) {
        problems.push(`byte ${String(start + i)} wrong`);
        break;
      }
    }
  }
  return { problems, ms };
}

async function sequential(): Promise<{ mbPerS: number; problems: string[] }> {
  const t0 = performance.now();
  const response = await fetch(URL_OF_PROBE);
  const problems: string[] = [];
  if (response.status !== 200) problems.push(`sequential status ${String(response.status)}`);
  const reader = response.body?.getReader();
  let total = 0;
  if (reader !== undefined) {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      // Every 4,099th byte is compared: the whole file is compared by the ranged reads.
      for (let i = (4099 - (total % 4099)) % 4099; i < value.length; i += 4099) {
        if (value[i] !== probeByte(PROBE_SEED, total + i)) {
          problems.push(`sequential byte ${String(total + i)} wrong`);
          break;
        }
      }
      total += value.length;
    }
  }
  if (total !== PROBE_FILE_BYTES) problems.push(`sequential length ${String(total)}`);
  const seconds = (performance.now() - t0) / 1000;
  return { mbPerS: Math.round(total / 1_048_576 / seconds), problems };
}

async function edges(): Promise<string[]> {
  const problems: string[] = [];
  const tail = await fetch(URL_OF_PROBE, { headers: { Range: 'bytes=-16' } });
  const tailBody = new Uint8Array(await tail.arrayBuffer());
  if (tail.status !== 206 || tailBody.length !== 16) problems.push('suffix range');
  else if (tailBody[15] !== probeByte(PROBE_SEED, PROBE_FILE_BYTES - 1))
    problems.push('suffix byte');
  const open = await fetch(URL_OF_PROBE, {
    headers: { Range: `bytes=${String(PROBE_FILE_BYTES - 4)}-` },
  });
  const openBody = new Uint8Array(await open.arrayBuffer());
  if (open.status !== 206 || openBody.length !== 4) problems.push('open range');
  const beyond = await fetch(URL_OF_PROBE, {
    headers: { Range: `bytes=${String(PROBE_FILE_BYTES)}-` },
  });
  if (beyond.status !== 416) problems.push(`unsatisfiable gave ${String(beyond.status)}`);
  if (beyond.headers.get('Content-Range') !== `bytes */${String(PROBE_FILE_BYTES)}`)
    problems.push('416 Content-Range');
  const multi = await fetch(URL_OF_PROBE, { headers: { Range: 'bytes=0-1,4-5' } });
  await multi.arrayBuffer();
  if (multi.status !== 200) problems.push(`multi-range gave ${String(multi.status)}`);
  return problems;
}

try {
  const problems: string[] = [];
  const seq = await sequential();
  problems.push(...seq.problems);
  const times: number[] = [];
  for (const start of rangeOffsets(PROBE_SEED, RANGE_COUNT, PROBE_FILE_BYTES - RANGE_BYTES + 1)) {
    const result = await readRange(start, start + RANGE_BYTES - 1);
    problems.push(...result.problems);
    times.push(result.ms);
    if (problems.length > 5) break;
  }
  problems.push(...(await edges()));
  const sorted = [...times].sort((a, b) => a - b);
  const totalMs = times.reduce((sum, t) => sum + t, 0);
  publishResult({
    outcome: problems.length === 0 && times.length === RANGE_COUNT ? 'pass' : 'fail',
    measured: {
      ranges: times.length,
      rangeBytes: RANGE_BYTES,
      fileBytes: PROBE_FILE_BYTES,
      p50Ms: Math.round(percentile(sorted, 0.5) * 100) / 100,
      p95Ms: Math.round(percentile(sorted, 0.95) * 100) / 100,
      maxMs: Math.round((sorted.at(-1) ?? 0) * 100) / 100,
      rangedMbPerS:
        Math.round(((times.length * RANGE_BYTES) / 1_048_576 / (totalMs / 1000)) * 10) / 10,
      sequentialMbPerS: seq.mbPerS,
      problems: problems.length === 0 ? 'none' : problems.join('; ').slice(0, 300),
    },
    note: 'handler path with the file in the system cache, not the disk (plan 4.9)',
  });
} catch (error) {
  publishError(error);
}
