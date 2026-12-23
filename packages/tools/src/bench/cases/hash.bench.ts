/**
 * SHA-256 of 64 KiB by the three implementations (M0 plan 5.1; PERF-IO-07): TypeScript, the Wasm
 * kernel and Node `crypto`. The value is the throughput in MB/s (10^6 bytes) at the median latency;
 * every process asserts the digest.
 */
import { sha256, toHex } from '@miltiadis/domain';
import { createWasmHasherFactory } from '@miltiadis/sim';
import { sha256NodeFactory } from '../../hash/sha256-node.ts';
import type { TimedCase } from '../registry.ts';
import { attachKernels, PATTERN_SHA256, shaPattern } from './kernels.ts';

interface State {
  readonly input: Uint8Array;
  readonly digest: (bytes: Uint8Array) => Uint8Array;
  last: Uint8Array;
}

function hashCase(
  name: 'ts' | 'wasm' | 'node',
  digestOf: () => Promise<State['digest']>,
): TimedCase<State> {
  const id = `hash.sha256-64k.${name}`;
  return {
    kind: 'timed',
    id,
    budgetIds: [id],
    runtime: 'node',
    kernelSet: name === 'node' ? 'none' : name,
    unit: 'MB/s',
    expectedChecksum: PATTERN_SHA256,
    async setup() {
      return { input: shaPattern(), digest: await digestOf(), last: new Uint8Array(32) };
    },
    run(state) {
      state.last = state.digest(state.input);
      return state.last[0] ?? 0;
    },
    checksum: (state) => toHex(state.last),
    toValue: (latencyMs) => 65_536 / 1000 / latencyMs,
  };
}

export const hashCases = [
  hashCase('ts', () => Promise.resolve(sha256)),
  hashCase('wasm', async () => {
    const factory = createWasmHasherFactory(await attachKernels());
    return (bytes) => factory.create().update(bytes).digest();
  }),
  hashCase('node', () =>
    Promise.resolve((bytes) => sha256NodeFactory.create().update(bytes).digest()),
  ),
];
