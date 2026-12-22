/**
 * Spike S-03: ranged reads through `app://bundle/~probe/` (M0 plan 4.9, 10.4).
 *
 * @remarks
 * Owns: the S-03 criterion: the probe worker's 200 seeded ranges of 64 KiB are all right (it fails at
 * the first that is not) and their p95 latency is recorded; and the edge forms (`bytes=-n`, an open
 * range at the end, an unsatisfiable range answered `416`, two ranges answered whole).
 * Does not own: the reads (`workers/probe/ranged-read.ts`), the handler (`main/protocol/handler.ts`),
 * the file (`main/probe/probe-file.ts`) or the `protocol.registerSource()` comparison, which main measures (it cannot be read from this page:
 * `connect-src 'self'` allows the one origin only).
 * Runs in: Electron renderer (sandboxed). The file sits in the system file cache, so this measures
 * the handler path and not the disk (plan 4.9).
 */
import {
  PROBE_FILE_BYTES,
  PROBE_SEED,
  PROBE_URL_PATH,
  probeByte,
  RANGE_BYTES,
  RANGE_COUNT,
} from '../../ipc-contract/probe-pattern.ts';
import { askProbeWorker, startProbeWorker } from './probe-client.ts';
import { publishError, publishResult } from './spike-result.ts';

const URL_OF_PROBE = new URL(PROBE_URL_PATH, location.origin).href;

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
  const worker = startProbeWorker();
  const { part } = await askProbeWorker(worker, {
    kind: 'ranged-read',
    url: URL_OF_PROBE,
    fileBytes: PROBE_FILE_BYTES,
    seed: PROBE_SEED,
  });
  worker.close();
  const problems = await edges();
  publishResult({
    outcome: problems.length === 0 ? 'pass' : 'fail',
    measured: {
      ranges: RANGE_COUNT,
      rangeBytes: RANGE_BYTES,
      fileBytes: part.fileBytes,
      p50Ms: part.range64kP50Ms,
      p95Ms: part.range64kP95Ms,
      sequentialMbPerS: part.sequentialMbPerS,
      problems: problems.length === 0 ? 'none' : problems.join('; ').slice(0, 300),
    },
    note: 'read by the probe worker; handler path with the file in the system cache, not the disk (plan 4.9)',
  });
} catch (error) {
  publishError(error);
}
