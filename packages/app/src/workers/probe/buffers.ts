/**
 * How much shared memory this machine gives: the buffer ceilings of the hardware probe (M0 plan 4.9;
 * spike S-05; PERF-MEM-12).
 *
 * @remarks
 * Owns: the search for the largest single `SharedArrayBuffer`, the largest total and the largest fixed
 * shared `WebAssembly.Memory`, each up to the cap; and the reserved memory of the commit question.
 * Does not own: the cap (main), the marker that main keeps for an attempt that ends the process, or
 * whether Windows charges a reserved memory (main measures it).
 * Runs in: Web Worker. The allocator is an argument, so a test needs no gigabytes.
 *
 * Nothing is written into a buffer, so none of it becomes resident on purpose. A step is announced and
 * answered before each attempt.
 *
 * UNITS: bytes, except `maxWasmSharedPages`, in pages of 64 KiB.
 */
import type { BuffersPart } from '../probe-messages.ts';
import type { Step } from '../serve.ts';

const MIB = 1024 * 1024;
const FIRST = 256 * MIB;
/** The search for the single ceiling ends at this distance. */
const PRECISION = 64 * MIB;
const PAGE = 64 * 1024;
const WASM_STEP_PAGES = 4096;
/** The most pages a 32-bit memory can have. */
const WASM_MAX_PAGES = 65_536;

/** Makes shared memory; throws when the runtime refuses. */
export interface Allocator {
  readonly shared: (bytes: number) => unknown;
  readonly wasm: (pages: number) => unknown;
}

const runtime: Allocator = {
  shared: (bytes) => new SharedArrayBuffer(bytes),
  wasm: (pages) => new WebAssembly.Memory({ initial: pages, maximum: pages, shared: true }),
};

/** The memory of the commit question: 1 GiB (M0 plan 4.9). */
const RESERVE_PAGES = 16_384;

/**
 * Makes one untouched fixed memory of 1 GiB and holds it during the step `reserve.held`, so that main can
 * compare the process's private bytes with those at `reserve.before`. Returns whether it was made.
 */
export async function reserveMemory(step: Step): Promise<boolean> {
  await step('reserve.before');
  let held: unknown;
  try {
    held = runtime.wasm(RESERVE_PAGES);
  } catch {
    return false;
  }
  await step('reserve.held');
  // Used after the step, so the memory is alive until main has read the figure.
  return held !== undefined;
}

/** Measures the ceilings up to `capBytes`. */
export async function measureBuffers(
  capBytes: number,
  step: Step,
  allocate: Allocator = runtime,
): Promise<BuffersPart> {
  const limit = { reached: false };
  /** One attempt; what it made, or `undefined` when the runtime refused. */
  const attempt = async (label: string, make: () => unknown): Promise<unknown> => {
    await step(label);
    try {
      return make();
    } catch {
      limit.reached = true;
      return undefined;
    }
  };
  const fits = async (bytes: number): Promise<boolean> =>
    (await attempt(`single.${String(bytes / MIB)}`, () => allocate.shared(bytes))) !== undefined;

  // Double up to the cap, then bisect between the last size that fitted and the first that did not.
  const cap = Math.floor(capBytes / PRECISION) * PRECISION;
  let single = 0;
  let tooLarge = Infinity;
  for (let size = Math.min(FIRST, cap); size > single; size = Math.min(size * 2, cap)) {
    if (!(await fits(size))) {
      tooLarge = size;
      break;
    }
    single = size;
  }
  while (tooLarge - single > PRECISION && tooLarge !== Infinity) {
    const middle = Math.floor((single + tooLarge) / 2 / PRECISION) * PRECISION;
    if (await fits(middle)) single = middle;
    else tooLarge = middle;
  }

  const held: unknown[] = [];
  while ((held.length + 1) * FIRST <= capBytes) {
    const block = await attempt(`total.${String(((held.length + 1) * FIRST) / MIB)}`, () =>
      allocate.shared(FIRST),
    );
    if (block === undefined) break;
    held.push(block);
  }
  const total = held.length * FIRST;
  held.length = 0;

  let wasm = 0;
  while (wasm < WASM_MAX_PAGES && (wasm + WASM_STEP_PAGES) * PAGE <= capBytes) {
    const pages = wasm + WASM_STEP_PAGES;
    const memory = await attempt(`wasm.${String(pages)}`, () => allocate.wasm(pages));
    if (memory === undefined) break;
    wasm = pages;
  }

  return {
    maxSingleSharedBytes: single,
    maxTotalSharedBytes: total,
    maxWasmSharedPages: wasm,
    atLimit: limit.reached ? 'exception' : 'not-reached',
  };
}
