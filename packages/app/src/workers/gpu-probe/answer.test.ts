import { GpuProbe } from '@miltiadis/domain';
import { expect, test } from 'vitest';
import { answerFor, type GpuAdapterFacts, type GpuEntry } from './answer.ts';

const MIB = 1024 * 1024;

/** What an adapter of the table differs in from a good one. */
interface Differs {
  readonly info?: Partial<GpuAdapterFacts['info']>;
  readonly limits?: Partial<GpuAdapterFacts['limits']>;
  readonly features?: readonly string[];
  readonly refuses?: boolean;
}

/** A `navigator.gpu` with one adapter, and what was asked of it. */
function machine({ info, limits, features = ['shader-f16'], refuses = false }: Differs = {}) {
  const calls: unknown[] = [];
  const gpu: GpuEntry = {
    requestAdapter: (options) => {
      calls.push(options);
      return Promise.resolve({
        info: {
          vendor: 'amd',
          architecture: 'gcn-5',
          device: '',
          description: '',
          isFallbackAdapter: false,
          ...info,
        },
        limits: {
          maxTextureDimension2D: 8192,
          maxStorageBufferBindingSize: 128 * MIB,
          ...limits,
        },
        features,
        requestDevice: () => {
          calls.push('device');
          if (refuses) return Promise.reject(new TypeError('/home/pat refused'));
          return Promise.resolve({ destroy: () => void calls.push('destroy') });
        },
      });
    },
  };
  return { gpu, calls };
}

test(
  'the WebGPU probe takes a device only from a hardware adapter with the core limits, destroys it at once and answers within the profile format',
  { tags: ['format'] },
  async () => {
    // Expected: M0 plan 4.10, 10.4 (S-14) and R4 GPU-03 steps 1 to 4; the limits are WebGPU's core
    // defaults.
    const noAdapter: GpuEntry = { requestAdapter: () => Promise.resolve(null) };
    const software = { status: 'unavailable', reason: 'software-adapter' };
    const refused: readonly (readonly [GpuEntry | undefined, object])[] = [
      [undefined, { reason: 'no-api' }],
      [noAdapter, { reason: 'no-adapter' }],
      [machine({ info: { isFallbackAdapter: true } }).gpu, software],
      [machine({ info: { architecture: 'SwiftShader' } }).gpu, software],
      [machine({ info: { description: 'llvmpipe (LLVM 19.1, 256 bits)' } }).gpu, software],
      [machine({ info: { device: 'lavapipe' } }).gpu, software],
      [machine({ info: { description: 'Microsoft Basic Render Driver' } }).gpu, software],
      [machine({ limits: { maxTextureDimension2D: 4096 } }).gpu, { reason: 'limits' }],
      [machine({ limits: { maxStorageBufferBindingSize: 64 * MIB } }).gpu, { reason: 'limits' }],
    ];
    for (const [gpu, expected] of refused) {
      expect(GpuProbe.parse(await answerFor(gpu))).toMatchObject(expected);
    }

    // The device's own message may hold a path: only the class of the error is kept.
    expect(await answerFor(machine({ refuses: true }).gpu)).toEqual({
      status: 'unavailable',
      reason: 'device-failed',
      detail: 'TypeError',
    });

    const long = 'x'.repeat(300);
    const good = machine({
      info: { vendor: long, architecture: long, device: long, description: long },
      features: [long, ...Array.from({ length: 70 }, (_, i) => `feature-${String(i)}`)],
    });
    const answer = GpuProbe.parse(await answerFor(good.gpu));
    expect(answer).toMatchObject({
      status: 'available',
      isFallbackAdapter: false,
      maxTextureDimension2D: 8192,
      maxStorageBufferBindingSize: 128 * MIB,
    });
    // High performance, and nothing that would force a software adapter into service.
    expect(good.calls).toEqual([{ powerPreference: 'high-performance' }, 'device', 'destroy']);
  },
);
