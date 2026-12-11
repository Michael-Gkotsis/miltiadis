/**
 * S-03, recorded and not gated: the same ranged reads through `protocol.handle` (our handler) and
 * through `protocol.registerSource()`, which serves a scheme from disk with no JavaScript handler
 * (experimental in Electron 45; M0 plan 10.4).
 *
 * @remarks
 * Owns: the timing of 200 seeded 64 KiB ranges from main with `net.fetch`, for any URL.
 * Does not own: registering the second scheme (`index.ts`) or the gated page measurement (`renderer/spikes/s03.ts`).
 * Runs in: Electron main, in a spike build only.
 *
 * The page cannot make this measurement: `connect-src 'self'` allows the one origin, and the plan
 * forbids widening the policy for a comparison. Both numbers come from main, so they compare like with like.
 */
import {
  percentile,
  PROBE_FILE_BYTES,
  PROBE_SEED,
  probeByte,
  RANGE_BYTES,
  RANGE_COUNT,
  rangeOffsets,
} from '../../ipc-contract/probe-pattern.ts';

/** The `fetch` of `electron.net`, as far as this module needs it. */
export type Fetch = (url: string, init: { headers: Record<string, string> }) => Promise<Response>;

/** Reads the 200 ranges of `url`; the result is `unavailable: <why>` when a read fails. */
export async function timeRanges(
  fetch: Fetch,
  url: string,
  prefix: string,
): Promise<Record<string, number | string>> {
  const times: number[] = [];
  try {
    for (const start of rangeOffsets(PROBE_SEED, RANGE_COUNT, PROBE_FILE_BYTES - RANGE_BYTES + 1)) {
      const end = start + RANGE_BYTES - 1;
      const t0 = performance.now();
      const response = await fetch(url, {
        headers: { Range: `bytes=${String(start)}-${String(end)}` },
      });
      const body = new Uint8Array(await response.arrayBuffer());
      times.push(performance.now() - t0);
      if (response.status !== 206 || body.length !== RANGE_BYTES) {
        return {
          [`${prefix}.result`]: `unavailable: status ${String(response.status)}, ${String(body.length)} bytes`,
        };
      }
      for (let i = 0; i < body.length; i += 4093) {
        if (body[i] !== probeByte(PROBE_SEED, start + i)) {
          return { [`${prefix}.result`]: `unavailable: wrong byte at ${String(start + i)}` };
        }
      }
    }
  } catch (error) {
    return {
      [`${prefix}.result`]:
        `unavailable: ${error instanceof Error ? error.message : String(error)}`.slice(0, 200),
    };
  }
  const sorted = [...times].sort((a, b) => a - b);
  const round = (value: number): number => Math.round(value * 100) / 100;
  return {
    [`${prefix}.result`]: 'ok',
    [`${prefix}.p50Ms`]: round(percentile(sorted, 0.5)),
    [`${prefix}.p95Ms`]: round(percentile(sorted, 0.95)),
  };
}
