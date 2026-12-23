/**
 * The WebGPU probe: which answer the adapter the system offers gets (M0 plan 4.10; R4 GPU-03 steps 1
 * to 4, without a pipeline or a shader).
 *
 * @remarks
 * Owns: `answerFor`: the adapter request, the refusal of a software adapter, the limits, one device
 * that is destroyed at once, and the facts cut to the lengths of the profile format.
 * Does not own: the format (`GpuProbe` of `@miltiadis/domain`), the worker (`../gpu-probe.worker.ts`)
 * or the time limit (`../../renderer/shared/gpu-probe/`).
 * Runs in: Web Worker. It takes `navigator.gpu` as an argument, so a test needs no browser.
 *
 * SECURITY: the adapter is asked for with the browser's default switches and nothing that forces one
 * into service (GPU-01). A failure leaves as the class name of the error, never its message
 * (STD-LOG-02).
 */
import type { HardwareProfile } from '@miltiadis/domain';

/** The adapter's facts and the one thing asked of it; the browser's `GPUAdapter` is one. */
export interface GpuAdapterFacts {
  readonly info: {
    readonly vendor: string;
    readonly architecture: string;
    readonly device: string;
    readonly description: string;
    readonly isFallbackAdapter: boolean;
  };
  readonly limits: {
    readonly maxTextureDimension2D: number;
    readonly maxStorageBufferBindingSize: number;
  };
  readonly features: Iterable<string>;
  requestDevice(): Promise<{ destroy(): void }>;
}

/** The part of `navigator.gpu` that the probe uses. */
export interface GpuEntry {
  requestAdapter(options: {
    readonly powerPreference: 'high-performance';
  }): Promise<GpuAdapterFacts | null>;
}

/** The software adapters of GPU-03, which are slower than the application's own CPU kernels. */
const SOFTWARE = /swiftshader|llvmpipe|lavapipe|basic render/i;
/** What the shaders of GPU-04 need: the core WebGPU defaults for texture side and storage binding. */
const MIN_TEXTURE_SIDE = 8192;
const MIN_STORAGE_BYTES = 128 * 1024 * 1024;

type Refusal = Extract<HardwareProfile['webgpu'], { status: 'unavailable' }>;

const refused = (reason: Refusal['reason'], detail: string): Refusal => ({
  status: 'unavailable',
  reason,
  detail: detail.slice(0, 200),
});

/** What `gpu`, which a system without WebGPU does not have, comes to. */
export async function answerFor(gpu: GpuEntry | undefined): Promise<HardwareProfile['webgpu']> {
  if (gpu === undefined) return refused('no-api', 'navigator.gpu is missing');
  const adapter = await gpu.requestAdapter({ powerPreference: 'high-performance' });
  if (adapter === null) return refused('no-adapter', 'requestAdapter gave no adapter');
  const { vendor, architecture, device, description, isFallbackAdapter } = adapter.info;
  const names = [vendor, architecture, device, description].filter(Boolean).join(' ');
  if (isFallbackAdapter || SOFTWARE.test(names)) return refused('software-adapter', names);
  const { maxTextureDimension2D, maxStorageBufferBindingSize } = adapter.limits;
  if (maxTextureDimension2D < MIN_TEXTURE_SIDE || maxStorageBufferBindingSize < MIN_STORAGE_BYTES) {
    return refused(
      'limits',
      `texture side ${String(maxTextureDimension2D)}, storage binding ${String(maxStorageBufferBindingSize)} bytes`,
    );
  }
  try {
    (await adapter.requestDevice()).destroy();
  } catch (error) {
    return refused('device-failed', error instanceof Error ? error.name : 'unknown error');
  }
  return {
    status: 'available',
    vendor: vendor.slice(0, 80),
    architecture: architecture.slice(0, 80),
    device: device.slice(0, 120),
    description: description.slice(0, 200),
    isFallbackAdapter,
    maxTextureDimension2D,
    maxStorageBufferBindingSize,
    features: [...adapter.features]
      .sort()
      .slice(0, 64)
      .map((feature) => feature.slice(0, 60)),
  };
}
