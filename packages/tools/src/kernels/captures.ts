/**
 * Kernel captures on the command line: the committed samples, and the replay of a file (M2 plan 3.9, 7.4).
 *
 * @remarks
 * Owns: `sampleCaptures`, `runKernelCaptures` (`pnpm tools kernel:captures`) and `runKernelReplay`
 * (`pnpm tools kernel:replay`).
 * Does not own: the format and the replay itself (`@miltiadis/terrain/kernels`); the native replay
 * (`crates/kernels-check/tests/replay.rs`).
 * Runs in: Node 24 and 26 only.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { deflateRawSync } from 'node:zlib';
import { max } from '@miltiadis/domain';
import { FIXED_BYTES, SIZES } from '@miltiadis/domain/layout';
import {
  attachKernels,
  captureCall,
  captureEnd,
  compileKernels,
  createSmallestMemory,
  createTerrainMemory,
  KERNELS,
  readCapture,
  replayCapture,
  tileCases,
  writeCapture,
  type KernelCapture,
  type KernelName,
  type WasmModule,
  type WorkerKernels,
} from '@miltiadis/terrain/kernels';

const FOLDER = 'crates/kernels-check/vectors/captures';
const MODULE = 'packages/terrain/dist/kernels/kernels.wasm';

const attached = (
  memory: ReturnType<typeof createSmallestMemory>,
  module?: WasmModule,
): WorkerKernels => {
  const result = attachKernels(memory, module === undefined ? {} : { module });
  if (!result.ok) throw new Error(`attach refused: ${result.error.code}`);
  return result.value;
};

/** The calls of the start-up self-test as captures, by file name. */
export function sampleCaptures(): Map<string, Uint8Array> {
  const memory = createSmallestMemory();
  const worker = attached(memory);
  const files = new Map<string, Uint8Array>();
  const taking =
    (kernel: KernelName) =>
    (ctx: number, params: number): number => {
      const status = worker.set[kernel](ctx, params);
      const capture = captureCall(memory, kernel, params, status);
      files.set(`${KERNELS[kernel]}.kcap`, writeCapture(capture, deflateRawSync));
      return status;
    };
  tileCases(
    {
      id: 'ts',
      abiVersion: worker.set.abiVersion,
      tileDecode: taking('tileDecode'),
      tileFilter: taking('tileFilter'),
      pyramidReduce: taking('pyramidReduce'),
      tileUpsample: taking('tileUpsample'),
      losBatch: taking('losBatch'),
      losProfile: taking('losProfile'),
      windowBuild: taking('windowBuild'),
      viewshedR2: taking('viewshedR2'),
      viewshedR3: taking('viewshedR3'),
      classify: taking('classify'),
      slope: taking('slope'),
      profile: taking('profile'),
      samplePoints: taking('samplePoints'),
      exposure: taking('exposure'),
    },
    worker,
  );
  return files;
}

/** Writes the committed samples; needed after a change of the layout or of the ABI version. */
export function runKernelCaptures(root: string): number {
  mkdirSync(join(root, FOLDER), { recursive: true });
  for (const [name, bytes] of sampleCaptures()) {
    writeFileSync(join(root, FOLDER, name), bytes);
    console.log(`kernel:captures: ${FOLDER}/${name}, ${String(bytes.length)} bytes`);
  }
  return 0;
}

/** A memory as large as the offsets of the capture ask for. */
function memoryFor(capture: KernelCapture): ReturnType<typeof createSmallestMemory> {
  const beyond = max(0, captureEnd(capture) - FIXED_BYTES);
  const made = createTerrainMemory({
    poolBlocks: 1 + Math.ceil(beyond / SIZES.poolBlockBytes),
    heapPages: 1,
  });
  if (!made.ok) throw new Error(`no memory for the capture: ${made.error.code}`);
  return made.value;
}

/** Makes the call of a `.kcap` file again with both sets; 1 when one of them writes other bytes. */
export async function runKernelReplay(root: string, args: readonly string[]): Promise<number> {
  const [file, ...more] = args;
  if (file === undefined || more.length > 0) throw new Error('kernel:replay <file.kcap>');
  const read = readCapture(new Uint8Array(readFileSync(file)));
  if (!read.ok) {
    console.error(`kernel:replay: ${file} cannot be read: ${read.error.reason}`);
    return 1;
  }
  const capture = read.value;
  const path = join(root, MODULE);
  if (!existsSync(path)) throw new Error('run `pnpm kernels:build` first');
  const module = await compileKernels(new Uint8Array(readFileSync(path)));
  let isEqual = true;
  for (const use of [undefined, module]) {
    const memory = memoryFor(capture);
    const worker = attached(memory, use);
    const { id } = worker.set;
    const result = replayCapture(capture, memory, worker.set, worker.ctx);
    isEqual &&= result.isEqual;
    const verdict = result.isEqual ? 'the same bytes' : 'OTHER BYTES';
    console.log(
      `kernel:replay: ${KERNELS[capture.kernel]} with ${id}: status ${String(result.status)}, ${verdict}`,
    );
  }
  console.log(
    `kernel:replay: native: KCAP_FILE=${resolve(file)} cargo test -p kernels-check --test replay`,
  );
  return isEqual ? 0 : 1;
}
