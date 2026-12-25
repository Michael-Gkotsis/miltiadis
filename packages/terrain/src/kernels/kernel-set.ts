/**
 * One set of kernels, WebAssembly or TypeScript, behind one interface (M2 plan 7.2; IMP-01).
 *
 * @remarks
 * Owns: `KernelSet`; `wasmKernelSet`; which exports work on tiles (`KERNELS`) and which parameters each
 * one takes.
 * Does not own: the TypeScript set (`ts/kernel-set.ts`); choosing a set and changing to the other one
 * (`fallback.ts`).
 * Runs in: every runtime that runs kernels. No DOM, no Node imports.
 *
 * Adding a kernel: README.md in this folder.
 */
import { ABI_VERSION } from './abi.generated.ts';
import type { KernelInstance } from './load.ts';

/** The export behind each method. The order is that of `abi.json`. */
export const KERNELS = {
  tileDecode: 'tk_tile_decode',
  tileFilter: 'tk_tile_filter',
  pyramidReduce: 'tk_pyramid_reduce',
  tileUpsample: 'tk_tile_upsample',
  losBatch: 'tk_los_batch',
  losProfile: 'tk_los_profile',
  windowBuild: 'tk_window_build',
  viewshedR2: 'tk_viewshed_r2_sector',
  viewshedR3: 'tk_viewshed_r3_rows',
  classify: 'tk_classify_clearance',
  slope: 'tk_slope_band_tile',
  profile: 'tk_profile',
  samplePoints: 'tk_sample_points',
  exposure: 'tk_exposure_accumulate',
} as const;

/** A kernel that takes a record of parameters. */
export type KernelName = keyof typeof KERNELS;

/**
 * The kernels as jobs call them: `ctx` is the worker's context block, `params` the offset of a record in the
 * shared memory. Each returns a status and leaves it in `lastError`.
 */
export type KernelSet = Readonly<Record<KernelName, (ctx: number, params: number) => number>> & {
  readonly id: 'wasm' | 'ts';
  readonly abiVersion: number;
};

/** The kernels of an attached module. */
export function wasmKernelSet({ exports }: Pick<KernelInstance, 'exports'>): KernelSet {
  const call =
    (name: KernelName) =>
    (ctx: number, params: number): number =>
      exports[KERNELS[name]](ctx, params) >>> 0;
  return {
    id: 'wasm',
    abiVersion: ABI_VERSION,
    tileDecode: call('tileDecode'),
    tileFilter: call('tileFilter'),
    pyramidReduce: call('pyramidReduce'),
    tileUpsample: call('tileUpsample'),
    losBatch: call('losBatch'),
    losProfile: call('losProfile'),
    windowBuild: call('windowBuild'),
    viewshedR2: call('viewshedR2'),
    viewshedR3: call('viewshedR3'),
    classify: call('classify'),
    slope: call('slope'),
    profile: call('profile'),
    samplePoints: call('samplePoints'),
    exposure: call('exposure'),
  };
}
