// GENERATED: by `pnpm kernels:build` (packages/tools/src/kernels/gen-abi.ts) from crates/kernels-wasm/abi.json. Edit the JSON, not this file.

/** ABI version of the export list; `abi_version()` of the module returns it. */
export const ABI_VERSION = 2;

/** Pages of the shared memory the module may import at most (64 KiB each). */
export const MEMORY_MAX_PAGES = 65536;

/** Status codes of the exports; a status other than 0 is also in the context block's `lastError`. */
export const STATUS = {
  ok: 0,
  range: 1,
  misaligned: 2,
  countAboveLimit: 3,
} as const;

/** The largest count each export accepts; a larger one returns `STATUS.countAboveLimit`. */
export const LIMITS = {
  sk_sha256_compress: 1023,
  tk_checksum_u16: 1048576,
  tk_stack_probe: 24,
} as const;

/** Every export of the module, in `abi.json` order; the build fails on any other. */
export const EXPORT_NAMES = [
  'abi_version',
  'layout_hash',
  'sk_sha256_compress',
  'tk_checksum_u16',
  'tk_stack_probe',
  '__stack_pointer',
  '__heap_base',
] as const;

/** The module's exports. All arguments are byte offsets or counts, and every result is a `u32`. */
export interface KernelExports {
  /** The ABI version of the export list (2). */
  abi_version(): number;
  /** The layout hash the module was built for; the header holds it at +8. */
  layout_hash(): number;
  /** Compresses nBlocks 64-byte blocks at data into the 32-byte state at state. Returns a status; adds nBlocks to counter sha256Blocks. */
  sk_sha256_compress(ctx: number, state: number, data: number, nBlocks: number): number;
  /** The self-test checksum of nWords u16 words at data (0 on a bad argument; read lastError). Adds nWords to counter checksumWords. */
  tk_checksum_u16(ctx: number, data: number, nWords: number): number;
  /** The stack probe of plan 4.2: the mismatch count, 0 expected (0 on a bad argument; read lastError). Adds depth x 2,048 to counter stackProbeReads. */
  tk_stack_probe(ctx: number, depth: number, seed: number): number;
  /** Top of the stack in use; each worker sets it to its own block's stack top after instantiation (WASM-13). */
  readonly __stack_pointer: { value: number };
  /** End of the linker's data and default stack; at most 0x100000 (plan 4.4). */
  readonly __heap_base: { readonly value: number };
}
