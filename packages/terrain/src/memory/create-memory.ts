/**
 * Creates the one shared memory of the terrain kernels in the size that fits the machine (M2 plan 3.5, 5.2).
 *
 * @remarks
 * Owns: the memory classes, the choice of one from the hardware profile, and `createTerrainMemory`, which
 * reserves the memory and writes its header before any worker attaches.
 * Does not own: the layout (`@miltiadis/domain/layout`); who uses the tile pool and the work heap.
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * INVARIANT: the memory never grows (initial equals maximum), so a range checked once stays valid and
 * views never detach (WASM-12, WASM-14).
 */
import { assertLittleEndian, err, InvariantError, ok, type Result } from '@miltiadis/domain';
import {
  FIXED_BYTES,
  HEADER,
  LAYOUT_HASH,
  LAYOUT_MAGIC,
  LAYOUT_VERSION,
  PARTS,
  REGIONS,
  SIZES,
} from '@miltiadis/domain/layout';
import { ABI_VERSION } from '../kernels/abi.generated.ts';
import { webAssembly, type WasmMemory } from '../kernels/wasm-types.ts';
import { u32At } from './views.ts';

/** The two sizes that a memory class sets. */
export interface MemorySizes {
  /** Blocks of 512 KiB in the tile pool, at most 4,096. */
  readonly poolBlocks: number;
  /** Pages of 64 KiB in the work heap. */
  readonly heapPages: number;
}

/** The name of a memory class. */
export type MemoryClass = 'small' | 'target' | 'large';

/** The memory classes: 736, 1,472 and 2,496 MiB with the fixed part. */
export const MEMORY_CLASSES: Readonly<Record<MemoryClass, MemorySizes>> = {
  small: { poolBlocks: 896, heapPages: 4096 },
  target: { poolBlocks: 2048, heapPages: 6656 },
  large: { poolBlocks: 3840, heapPages: 8704 },
};

/** What the choice of a class rests on. */
export interface MemoryFacts {
  /** Memory the operating system reports. */
  readonly totalBytes: number;
  /** Most pages of a shared memory that this machine granted, or null when it was not measured. */
  readonly maxSharedPages: number | null;
  /** Whether the system charges a whole reservation at once, as Windows may. */
  readonly isReservationCharged: boolean;
}

/** UNITS: bytes. A machine with 6 or 12 GB reports a little less, so the limits lie half a GiB below. */
const TARGET_FROM_BYTES = 5.5 * 1_073_741_824;
/** UNITS: bytes. */
const LARGE_FROM_BYTES = 11.5 * 1_073_741_824;

/** Pages of 64 KiB of a whole memory with these sizes. */
export const pagesOf = (sizes: MemorySizes): number =>
  (FIXED_BYTES + sizes.poolBlocks * SIZES.poolBlockBytes) / SIZES.wasmPageBytes + sizes.heapPages;

/** The memory class for a machine. */
export function memoryClassFor(facts: MemoryFacts): MemoryClass {
  const order = ['small', 'target', 'large'] as const;
  let at = facts.totalBytes >= LARGE_FROM_BYTES ? 2 : facts.totalBytes >= TARGET_FROM_BYTES ? 1 : 0;
  if (facts.isReservationCharged && at > 0) at -= 1;
  const cap = facts.maxSharedPages ?? Number.POSITIVE_INFINITY;
  while (at > 0 && pagesOf(MEMORY_CLASSES[order[at] ?? 'small']) > cap) at -= 1;
  return order[at] ?? 'small';
}

/** The system did not grant the memory. The caller tries the next smaller class. */
export interface MemoryError {
  readonly code: 'memory.reserve';
}

/**
 * Creates the memory and writes its header. Call it once, in the thread that then posts the memory to the
 * workers; each worker attaches with `instantiateKernels`.
 *
 * @throws InvariantError `det.endian` on a big-endian host.
 */
export function createTerrainMemory(sizes: MemorySizes): Result<WasmMemory, MemoryError> {
  assertLittleEndian();
  const wasm = webAssembly();
  const pages = pagesOf(sizes);
  let memory: WasmMemory;
  try {
    memory = new wasm.Memory({ initial: pages, maximum: pages, shared: true });
  } catch {
    return err({ code: 'memory.reserve' });
  }
  const header = u32At(memory, PARTS.header.offset, HEADER.BYTES / 4);
  const heapOffset = FIXED_BYTES + sizes.poolBlocks * SIZES.poolBlockBytes;
  // The other fields stay 0: a new memory is zero-filled.
  header[HEADER.magic / 4] = LAYOUT_MAGIC;
  header[HEADER.layoutVersion / 4] = LAYOUT_VERSION;
  header[HEADER.layoutHash / 4] = LAYOUT_HASH;
  header[HEADER.abiVersion / 4] = ABI_VERSION;
  header[HEADER.workerCapacity / 4] = SIZES.workerCapacity;
  header[HEADER.workerBlockBytes / 4] = SIZES.workerBlockBytes;
  header[HEADER.workerBlocksOffset / 4] = REGIONS.workerBlocks.offset;
  header[HEADER.memoryPages / 4] = pages;
  header[HEADER.tilePoolOffset / 4] = FIXED_BYTES;
  header[HEADER.tilePoolBlocks / 4] = sizes.poolBlocks;
  header[HEADER.workHeapOffset / 4] = heapOffset;
  header[HEADER.workHeapPages / 4] = sizes.heapPages;
  return ok(memory);
}

/**
 * A memory of 37 MiB, for the hardware probe, the benchmarks and the tests: the fixed part, 8 blocks of
 * tiles and 1 MiB of work heap.
 *
 * @throws InvariantError `memory.reserve` when the system does not grant even that.
 */
export function createSmallestMemory(): WasmMemory {
  const memory = createTerrainMemory({ poolBlocks: 8, heapPages: 16 });
  if (!memory.ok) throw new InvariantError(memory.error.code);
  return memory.value;
}
